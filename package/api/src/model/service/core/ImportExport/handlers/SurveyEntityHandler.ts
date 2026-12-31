import { Readable } from 'stream'

import { Survey, SurveyLanguage } from 'veysur-common'

import {
  RepoEmailTemplate,
  RepoFile,
  RepoSurvey,
  RepoSurveyLanguage,
  RepoSurveyParticipantAttribute,
  RepoSurveyParticipantAttributeLanguage,
  RepoSurveyVersion,
  RepoSurveyVersionData,
} from 'model'
import { AclContext } from 'model/entity/AclContext'
import { StorageConfig } from 'model/service/core/ServiceFile/FileS3Config'

import {
  EntityHandlerInterface,
  EntityExportContext,
  ExportOptions,
  FormatFileEntry,
  EntityEmbeddedFileManifestEntry,
  ImportValidationResult,
  PersistImportContext,
} from '../EntityHandlerInterface'
import { FormatHandlerInterface } from '../format/FormatHandlerInterface'
import { buildStructuralSurveyJson } from './util/buildStructuralSurveyJson'
import { VsstExportCollector } from './SurveyEntityHandler/VsstExportCollector'
import { VsstImportParser } from './SurveyEntityHandler/VsstImportParser'
import { VsstImportResolver } from './SurveyEntityHandler/VsstImportResolver'
import { VsstImportPersister } from './SurveyEntityHandler/VsstImportPersister'
import { exportSurveyToMarkdown } from './SurveyEntityHandler/MarkdownSurveyExporter'
import { parseMarkdownSurvey } from './SurveyEntityHandler/MarkdownSurveyParser'
import { MarkdownImportResolver } from './SurveyEntityHandler/MarkdownImportResolver'
import { MarkdownImportPersister } from './SurveyEntityHandler/MarkdownImportPersister'
import { buildSurveyVersionArchiveFiles } from './util/surveyVersionArchive'
import {
  EmailTemplateEntry,
  SurveyVersionArchiveRecord,
  VsstParticipantAttribute,
  VsstParsedBundle,
  VsstResolvedContext,
  MarkdownParsedBundle,
  MarkdownResolvedContext,
} from './SurveyEntityHandler/types'

/**
 * Survey entity handler for import/export
 *
 * Exports and imports live survey structure + embedded answer-option images
 * as a .vsst ZIP archive. Delegates each concern to a focused collaborator.
 *
 * SurveyEntityHandler (orchestrator)
 * ├── VsstExportCollector  — fetch survey + image metadata from repos
 * ├── VsstImportParser     — validate ZIP structure; extract JSON + manifest
 * ├── VsstImportResolver   — ID translation, validation, file resolution
 * └── VsstImportPersister  — upload images to S3, persist all in one transaction
 */
export class SurveyEntityHandler implements EntityHandlerInterface {
  entityType = 'survey'

  private collector: VsstExportCollector
  private parser: VsstImportParser
  private resolver: VsstImportResolver
  private persister: VsstImportPersister
  private markdownResolver: MarkdownImportResolver
  private markdownPersister: MarkdownImportPersister

  constructor(
    repoSurvey: RepoSurvey,
    repoSurveyLanguage?: RepoSurveyLanguage,
    repoFile?: RepoFile,
    storageConfig?: StorageConfig,
    repoSurveyParticipantAttribute?: RepoSurveyParticipantAttribute,
    repoSurveyParticipantAttributeLanguage?: RepoSurveyParticipantAttributeLanguage,
    repoEmailTemplate?: RepoEmailTemplate,
    repoSurveyVersion?: RepoSurveyVersion,
    repoSurveyVersionData?: RepoSurveyVersionData,
  ) {
    this.collector = new VsstExportCollector(
      repoSurvey,
      repoSurveyLanguage,
      repoFile,
      storageConfig,
      repoSurveyParticipantAttribute,
      repoSurveyParticipantAttributeLanguage,
      repoEmailTemplate,
      repoSurveyVersion,
      repoSurveyVersionData,
    )
    this.parser = new VsstImportParser()
    this.resolver = new VsstImportResolver(repoSurvey, repoFile)
    this.persister = new VsstImportPersister(
      repoSurvey,
      repoSurveyLanguage,
      repoFile,
      storageConfig,
      repoSurveyParticipantAttribute,
      repoSurveyParticipantAttributeLanguage,
      repoEmailTemplate,
      repoSurveyVersion,
      repoSurveyVersionData,
    )
    this.markdownResolver = new MarkdownImportResolver(repoSurvey)
    this.markdownPersister = new MarkdownImportPersister(repoSurvey)
  }

  async fetchForExport(
    surveyId: string,
    context: EntityExportContext,
    options?: ExportOptions,
  ): Promise<unknown> {
    return this.collector.collect(surveyId, context, options)
  }

  /**
   * .vsst has no response data (survey structure + embedded answer-option
   * images only), so collect() is already cheap — no separate lightweight
   * query is worth writing; just run it and sum the image sizes it found.
   */
  async estimateExportSize(
    entityId: string,
    context: EntityExportContext,
    options?: ExportOptions,
  ): Promise<number> {
    const { embeddedFileEntries } = await this.collector.collect(
      entityId,
      context,
      options,
    )
    return embeddedFileEntries.reduce(
      (sum, entry) => sum + (entry.size ?? 0),
      0,
    )
  }

  async prepareExportData(
    data: unknown,
    formatHandler: FormatHandlerInterface,
    _options?: ExportOptions,
  ): Promise<Readable> {
    if (formatHandler.format === 'markdown') {
      const { survey } = data as { survey: Survey }
      return formatHandler.serialize(exportSurveyToMarkdown(survey))
    }

    const {
      survey,
      surveyLanguages = [],
      embeddedFileEntries,
      participantAttributes = [],
      emailTemplates = [],
      versions = [],
    } = data as {
      survey: Survey
      surveyLanguages: SurveyLanguage[]
      embeddedFileEntries: EntityEmbeddedFileManifestEntry[]
      participantAttributes: VsstParticipantAttribute[]
      emailTemplates: EmailTemplateEntry[]
      versions: SurveyVersionArchiveRecord[]
    }

    const surveyJson = buildStructuralSurveyJson(survey)

    const files: FormatFileEntry[] = [
      {
        filename: 'survey.json',
        content: JSON.stringify(surveyJson, null, 2),
      },
    ]

    for (const lang of surveyLanguages) {
      files.push({
        filename: `surveyLanguages/${lang.languageCode}.json`,
        content: JSON.stringify(
          { languageCode: lang.languageCode, data: lang.data ?? {} },
          null,
          2,
        ),
      })
    }

    for (const attribute of participantAttributes) {
      files.push({
        filename: `participantAttributes/${attribute.name}.json`,
        content: JSON.stringify(attribute, null, 2),
      })
    }

    for (const template of emailTemplates) {
      files.push({
        filename: `templates/${template.type}-${template.lang}.json`,
        content: JSON.stringify(template, null, 2),
      })
    }

    for (const versionFile of buildSurveyVersionArchiveFiles(versions)) {
      files.push(versionFile)
    }

    if (embeddedFileEntries?.length > 0) {
      const manifest = { version: '1.0', files: embeddedFileEntries }
      files.push({
        filename: 'files/manifest.json',
        content: JSON.stringify(manifest, null, 2),
      })
      for (const entry of embeddedFileEntries) {
        files.push({
          filename: entry.archiveEntryPath,
          size: entry.size,
          stream: this.collector.makeBinaryFileStream(entry),
        })
      }
    }

    return formatHandler.serialize(files)
  }

  async parseImportData(
    input: Readable,
    formatHandler: FormatHandlerInterface,
    context?: { importFileId?: string; surveyId?: string },
  ): Promise<VsstParsedBundle | MarkdownParsedBundle> {
    if (formatHandler.format === 'markdown') {
      const markdownText = (await formatHandler.parse(input, context)) as string
      return parseMarkdownSurvey(markdownText, { surveyId: context?.surveyId })
    }
    return this.parser.parse(input, formatHandler, context)
  }

  async validateImport(
    data: unknown,
    options: { force?: boolean; projectId: string; aclContext: AclContext },
  ): Promise<
    ImportValidationResult<VsstResolvedContext | MarkdownResolvedContext>
  > {
    const bundle = data as VsstParsedBundle | MarkdownParsedBundle
    if ((bundle as MarkdownParsedBundle).sourceFormat === 'markdown') {
      return this.markdownResolver.resolve(
        bundle as MarkdownParsedBundle,
        options,
      )
    }
    return this.resolver.resolve(bundle as VsstParsedBundle, options)
  }

  async persistImport(
    data: unknown,
    context: PersistImportContext,
  ): Promise<{
    entityId: string
    hasIdTranslations?: boolean
    warnings?: unknown[]
  }> {
    const resolved = data as VsstResolvedContext | MarkdownResolvedContext
    if ((resolved as MarkdownResolvedContext).sourceFormat === 'markdown') {
      return this.markdownPersister.persist(
        resolved as MarkdownResolvedContext,
        context,
      )
    }
    return this.persister.persist(resolved as VsstResolvedContext, context)
  }

  getSupportedFormats(): string[] {
    return ['vsst', 'markdown']
  }

  getDefaultFormat(): string {
    return 'vsst'
  }
}

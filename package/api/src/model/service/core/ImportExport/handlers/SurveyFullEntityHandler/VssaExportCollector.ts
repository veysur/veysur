import { Readable } from 'stream'

import { ServerErrorBadRequest } from '@datacapy/server'
import { Survey, SurveyLanguage } from 'veysur-common'

import { createStorageAdaptor, contextForProject } from 'common'
import { RepoSurveyPublication } from 'model'
import { StorageConfig } from 'model/service/core/ServiceFile/FileS3Config'

import {
  EntityExportContext,
  FormatFileEntry,
  EntityEmbeddedFileManifestEntry,
} from '../../EntityHandlerInterface'
import {
  RawJson,
  ResponseFileManifestEntry,
} from '../SurveyPublicationEntityHandler/types'
import { buildStructuralSurveyJson } from '../util/buildStructuralSurveyJson'
import { buildSurveyVersionArchiveFiles } from '../util/surveyVersionArchive'
import { SurveyVersionArchiveRecord } from '../SurveyEntityHandler/types'
import { SurveyEntityHandler } from '../SurveyEntityHandler'
import {
  EmailTemplateEntry,
  VsstParticipantAttribute,
} from '../SurveyEntityHandler/types'
import { SurveyPublicationEntityHandler } from '../SurveyPublicationEntityHandler'
import {
  MAX_RESPONSE_EXPORT_FILE_COUNT,
  MAX_RESPONSE_EXPORT_TOTAL_SIZE,
} from '../util/responseFileExportLimits'

export class VssaExportCollector {
  constructor(
    private repoSurveyPublication: RepoSurveyPublication,
    private surveyHandler: SurveyEntityHandler,
    private pubHandler: SurveyPublicationEntityHandler,
    private storageConfig?: StorageConfig,
  ) {}

  async collect(
    surveyId: string,
    context: EntityExportContext,
    options?: Record<string, string | boolean | undefined>,
  ): Promise<{ entries: FormatFileEntry[]; cleanup: () => Promise<void> }> {
    const dsContext = contextForProject(context.projectId)

    // Fetch survey data and build survey.json
    const surveyData = (await this.surveyHandler.fetchForExport(
      surveyId,
      context,
      options,
    )) as {
      survey: Survey
      surveyLanguages: SurveyLanguage[]
      embeddedFileEntries: EntityEmbeddedFileManifestEntry[]
      participantAttributes?: VsstParticipantAttribute[]
      emailTemplates?: EmailTemplateEntry[]
      versions?: SurveyVersionArchiveRecord[]
    }

    const surveyJson = buildStructuralSurveyJson(surveyData.survey)

    const seenImageSets = new Set<string>(
      (surveyData.embeddedFileEntries ?? []).map((e) => e.imageSetId),
    )
    const seenSnapshotIds = new Set<string>()
    const allFileEntries: EntityEmbeddedFileManifestEntry[] = [
      ...(surveyData.embeddedFileEntries ?? []),
    ]
    const allResponseFileEntries: ResponseFileManifestEntry[] = []

    const entries: FormatFileEntry[] = [
      {
        filename: 'survey.json',
        content: JSON.stringify(surveyJson, null, 2),
      },
    ]

    for (const lang of surveyData.surveyLanguages ?? []) {
      entries.push({
        filename: `surveyLanguages/${lang.languageCode}.json`,
        content: JSON.stringify(
          { languageCode: lang.languageCode, data: lang.data ?? {} },
          null,
          2,
        ),
      })
    }

    for (const attribute of surveyData.participantAttributes ?? []) {
      entries.push({
        filename: `participantAttributes/${attribute.name}.json`,
        content: JSON.stringify(attribute, null, 2),
      })
    }

    for (const template of surveyData.emailTemplates ?? []) {
      entries.push({
        filename: `templates/${template.type}-${template.lang}.json`,
        content: JSON.stringify(template, null, 2),
      })
    }

    for (const versionFile of buildSurveyVersionArchiveFiles(
      surveyData.versions ?? [],
    )) {
      entries.push(versionFile)
    }

    const publications = await this.repoSurveyPublication.find(
      { surveyId },
      { context: dsContext },
    )

    for (const pub of publications) {
      const pubId = pub._id.toString()
      const pubData = (await this.pubHandler.fetchForExport(surveyId, context, {
        publicationId: pubId,
      })) as {
        publication: RawJson
        snapshot: RawJson | null
        snapshotData: RawJson
        publishSnapshotLanguages: RawJson[]
        responseEntries: FormatFileEntry[]
        publicationId: string
        embeddedFileEntries: EntityEmbeddedFileManifestEntry[]
        responseFileEntries?: ResponseFileManifestEntry[]
      }

      entries.push({
        filename: `publications/${pubId}.json`,
        content: JSON.stringify(pubData.publication, null, 2),
      })

      for (const entry of pubData.responseEntries ?? []) {
        entries.push({
          ...entry,
          filename: `responses/${pubId}/${entry.filename.slice('responses/'.length)}`,
        })
      }

      const publishSnapshotId =
        pubData.snapshot?._id?.toString() ??
        pubData.publication.publishSnapshotId?.toString()
      if (publishSnapshotId && !seenSnapshotIds.has(publishSnapshotId)) {
        seenSnapshotIds.add(publishSnapshotId)
        if (pubData.snapshot) {
          entries.push({
            filename: `snapshots/${publishSnapshotId}.json`,
            content: JSON.stringify(pubData.snapshot, null, 2),
          })
        }
        if (pubData.snapshotData) {
          entries.push({
            filename: `snapshotData/${publishSnapshotId}.json`,
            content: JSON.stringify(pubData.snapshotData, null, 2),
          })
        }
        for (const langSnap of pubData.publishSnapshotLanguages ?? []) {
          entries.push({
            filename: `publishSnapshotLanguages/${publishSnapshotId}/${langSnap.languageCode}.json`,
            content: JSON.stringify(langSnap, null, 2),
          })
        }
      }

      for (const entry of pubData.embeddedFileEntries ?? []) {
        if (!seenImageSets.has(entry.imageSetId)) {
          seenImageSets.add(entry.imageSetId)
          allFileEntries.push(entry)
        }
      }

      // Response files are per-response and per-fileId unique already
      // (never shared across publications), so no dedup keying is needed
      // here, unlike the image-set entries above.
      allResponseFileEntries.push(...(pubData.responseFileEntries ?? []))
    }

    // The per-publication guardrail in VsspExportCollector caps each
    // publication's response files individually, but a .vssa aggregates
    // every publication into one archive; each could pass its own cap
    // while the combined total still blows past what a single synchronous
    // export can safely bundle. Re-check across the full aggregate here.
    const totalFileCount = allFileEntries.length + allResponseFileEntries.length
    if (totalFileCount > MAX_RESPONSE_EXPORT_FILE_COUNT) {
      throw new ServerErrorBadRequest({
        message: `This export would bundle ${totalFileCount} files across all publications, exceeding the ${MAX_RESPONSE_EXPORT_FILE_COUNT} limit for a single export. Contact support to arrange an alternative.`,
      })
    }
    const totalFileSize = [...allFileEntries, ...allResponseFileEntries].reduce(
      (sum, entry) => sum + (entry.size ?? 0),
      0,
    )
    if (totalFileSize > MAX_RESPONSE_EXPORT_TOTAL_SIZE) {
      throw new ServerErrorBadRequest({
        message: `This export's files exceed the ${MAX_RESPONSE_EXPORT_TOTAL_SIZE} byte total size limit for a single export. Contact support to arrange an alternative.`,
      })
    }

    if (allFileEntries.length > 0) {
      const manifest = { version: '1.0', files: allFileEntries }
      entries.push({
        filename: 'files/manifest.json',
        content: JSON.stringify(manifest, null, 2),
      })
      for (const entry of allFileEntries) {
        entries.push({
          filename: entry.archiveEntryPath,
          size: entry.size,
          stream: this.makeBinaryFileStream(entry),
        })
      }
    }

    if (allResponseFileEntries.length > 0) {
      const entriesByBucket = new Map<string, ResponseFileManifestEntry[]>()
      for (const entry of allResponseFileEntries) {
        const group = entriesByBucket.get(entry.bucket) ?? []
        group.push(entry)
        entriesByBucket.set(entry.bucket, group)
      }
      for (const [bucket, bucketEntries] of entriesByBucket) {
        entries.push({
          filename: `files/response-manifest-${bucket}.json`,
          content: JSON.stringify(
            { version: '1.0', files: bucketEntries },
            null,
            2,
          ),
        })
      }
      for (const entry of allResponseFileEntries) {
        entries.push({
          filename: entry.archiveEntryPath,
          size: entry.size,
          stream: this.makeBinaryFileStream(entry),
        })
      }
    }

    return {
      entries,
      cleanup: async () => {},
    }
  }

  private makeBinaryFileStream(entry: {
    s3Key: string
    bucketType?: 'public' | 'private'
  }): () => Promise<Readable> {
    return async () => {
      const adaptor = createStorageAdaptor(this.storageConfig)
      const bucket =
        entry.bucketType === 'private'
          ? this.storageConfig.privateBucket
          : this.storageConfig.publicBucket
      try {
        const result = await adaptor.getObject({
          Bucket: bucket,
          Key: entry.s3Key,
        })
        return result.Body as Readable
      } catch {
        return Readable.from([])
      }
    }
  }
}

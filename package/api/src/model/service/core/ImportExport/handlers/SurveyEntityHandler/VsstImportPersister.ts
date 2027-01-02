import { DataSourceContext } from '@datacapy/om'
import {
  ALLOWED_FILE_MIME_TYPES,
  SettingSurvey,
  Survey,
  SurveyLanguage,
  SurveyLanguageAnswerOptionEntry,
  SurveyAnswerOptionImageValue,
  SurveyParticipantAttribute,
  SurveyParticipantAttributeLanguage,
  SurveyQuestion,
  SurveySection,
  SurveyContent,
  CONTENT_TYPES,
  File,
  SurveyVersion,
  SurveyVersionData,
  SurveyVersionProvenance,
} from 'veysur-common'
import {
  generateParticipantAttributeLanguageHash,
  generateParticipantAttributeStructureHash,
  generateSurveyContentHash,
  generateSurveyLanguageHash,
  generateSurveyStateHash,
} from 'veysur-common/util/generateSurveyHash'
import { genUniqueId } from '@datacapy/id'

import {
  createStorageAdaptor,
  generateImageSetBasePath,
  contextForProject,
} from 'common'
import {
  RepoEmailTemplate,
  RepoFile,
  RepoSurvey,
  RepoSurveyLanguage,
  RepoSurveyParticipantAttribute,
  RepoSurveyParticipantAttributeLanguage,
  RepoSurveyElement,
  RepoSurveySection,
  RepoSurveyVersion,
  RepoSurveyVersionData,
} from 'model'
import { AclContext } from 'model/entity/AclContext'
import { StorageConfig } from 'model/service/core/ServiceFile/FileS3Config'

import { EntityParsedData } from '../../EntityHandlerInterface'
import { entityStamp } from '../util/entityStamp'
import { importSectionFields } from '../util/importSectionFields'
import { FileReference } from '../../../ServiceFile/FileReference'
import {
  FileResolution,
  ResolvedEmailTemplate,
  ResolvedSurveyLanguage,
  VsstResolvedContext,
} from './types'

export class VsstImportPersister {
  constructor(
    private repoSurvey: RepoSurvey,
    private repoSurveyLanguage?: RepoSurveyLanguage,
    private repoFile?: RepoFile,
    private storageConfig?: StorageConfig,
    private repoSurveyParticipantAttribute?: RepoSurveyParticipantAttribute,
    private repoSurveyParticipantAttributeLanguage?: RepoSurveyParticipantAttributeLanguage,
    private repoEmailTemplate?: RepoEmailTemplate,
    private repoSurveyVersion?: RepoSurveyVersion,
    private repoSurveyVersionData?: RepoSurveyVersionData,
  ) {}

  async persist(
    data: VsstResolvedContext,
    context: { projectId: string; aclContext: AclContext },
  ): Promise<{ entityId: string; warnings?: unknown[] }> {
    const { projectId, aclContext } = context
    const userId = aclContext.jwt._id

    const dsContext = contextForProject(projectId)

    const repoSection =
      this.repoSurvey.getRepo<RepoSurveySection>('surveySection')
    const repoElement =
      this.repoSurvey.getRepo<RepoSurveyElement>('surveyElement')

    const unrestoredFileIds = await this.uploadBinaryFiles(
      data.fileResolutions,
      data.parsedData,
      dsContext,
    )

    const fileIdMap = this.buildFileIdMap(data.fileResolutions)
    const remappedLanguages = this.remapLanguageImages(
      data.surveyLanguages ?? [],
      fileIdMap,
      data.imageSetIdMap,
      data.survey._id,
      projectId,
    )
    const remappedVersions = (data.versions ?? []).map((version) =>
      this.remapVersionData(
        version,
        fileIdMap,
        data.imageSetIdMap,
        data.survey._id,
        projectId,
      ),
    )

    let survey: Survey

    await this.repoSurvey.transaction(dsContext, async (dsContext) => {
      survey = new Survey({ ...data.survey, ...entityStamp(userId) })
      await this.repoSurvey.create(survey, { context: dsContext })

      for (const sectionData of data.sections) {
        // Format boundary: the parsed JSON is structurally a section but typed
        // loosely (`kind` is a plain string). The model constructor narrows it.
        const section = new SurveySection({
          ...importSectionFields(sectionData),
          ...entityStamp(userId),
        } as ConstructorParameters<typeof SurveySection>[0])
        await repoSection.insertOne(section, { context: dsContext })
      }

      for (const elementData of data.elements) {
        const input = {
          ...elementData,
          ...entityStamp(userId),
        }
        const elementType = elementData.type
        const isContent =
          elementData.kind === 'content' ||
          (!!elementType &&
            (CONTENT_TYPES as readonly string[]).includes(elementType))
        const element = isContent
          ? new SurveyContent(
              input as ConstructorParameters<typeof SurveyContent>[0],
            )
          : new SurveyQuestion(
              input as ConstructorParameters<typeof SurveyQuestion>[0],
            )
        await repoElement.insertOne(element, {
          context: dsContext,
        })
      }

      if (this.repoSurveyLanguage) {
        for (const langData of remappedLanguages) {
          const surveyLanguage = new SurveyLanguage({
            _id: langData._id ?? genUniqueId(),
            surveyId: data.survey._id,
            languageCode: langData.languageCode,
            data: langData.data ?? {},
          })
          await this.repoSurveyLanguage.insertOne(surveyLanguage, {
            context: dsContext,
          })
        }
      }

      if (this.repoSurveyParticipantAttribute) {
        const participantAttributes = data.participantAttributes ?? []
        if (participantAttributes.length > 0) {
          const attributeDefs = participantAttributes.map((attrData) => ({
            name: attrData.name,
            required: attrData.required,
            internal: false,
            example: attrData.example ?? null,
          }))
          await this.repoSurveyParticipantAttribute.insertOne(
            new SurveyParticipantAttribute({
              surveyId: data.survey._id,
              attributes: attributeDefs,
            }),
            { context: dsContext },
          )

          if (this.repoSurveyParticipantAttributeLanguage) {
            const languageDataMap: Record<
              string,
              Record<string, { label?: string; description?: string }>
            > = {}
            for (const attrData of participantAttributes) {
              for (const [languageCode, langData] of Object.entries(
                attrData.languages ?? {},
              )) {
                if (!langData.label && !langData.description) continue
                if (!languageDataMap[languageCode])
                  languageDataMap[languageCode] = {}
                languageDataMap[languageCode][attrData.name] = langData
              }
            }
            for (const [languageCode, langData] of Object.entries(
              languageDataMap,
            )) {
              await this.repoSurveyParticipantAttributeLanguage.insertOne(
                new SurveyParticipantAttributeLanguage({
                  surveyId: data.survey._id,
                  languageCode,
                  data: langData,
                }),
                { context: dsContext },
              )
            }
          }
        }
      }

      if (this.repoFile) {
        for (const r of data.fileResolutions ?? []) {
          if (r.existingFileId || !r.manifestEntry) continue
          if (unrestoredFileIds.has(r.newFileId)) continue
          await this.repoFile.create(
            new File({
              _id: r.newFileId,
              filename: r.manifestEntry.filename,
              storedFilename: r.manifestEntry.filename,
              hash: r.manifestEntry.hash,
              size: r.manifestEntry.size,
              mimeType: r.manifestEntry.mimeType,
              filePath: r.newFilePath,
              uploadedAt: new Date(),
              createdById: userId,
              surveyId: data.survey._id,
              responseId: null,
              fileContext: r.manifestEntry.fileContext ?? 'survey',
              imageSetId: r.imageSetId,
              imageVariant: r.imageVariant,
              bucketType: 'public',
              createdAt: new Date(),
              updatedAt: new Date(),
              deletedAt: null,
              refs: null,
            }),
            { context: dsContext },
          )
        }
      }

      await this.persistVersions({
        versions: remappedVersions,
        surveyId: data.survey._id,
        userId,
        context: dsContext,
      })
    })

    if (this.repoEmailTemplate) {
      await this.persistEmailTemplates(
        data.emailTemplates ?? [],
        survey._id,
        dsContext,
      )
    }

    const warnings: unknown[] = []
    if (unrestoredFileIds.size > 0) {
      const names = (data.fileResolutions ?? [])
        .filter((r) => unrestoredFileIds.has(r.newFileId))
        .map((r) => r.manifestEntry?.filename)
        .filter(Boolean)
      warnings.push({
        message: `${unrestoredFileIds.size} embedded image(s) could not be restored from the archive and were skipped: ${names.join(', ')}`,
      })
    }

    return {
      entityId: survey._id,
      ...(warnings.length > 0 ? { warnings } : {}),
    }
  }

  private remapVersionData(
    version: NonNullable<VsstResolvedContext['versions']>[number],
    fileIdMap: Record<string, { newFileId: string; newFilePath: string }>,
    imageSetIdMap: Record<string, string>,
    surveyId: string,
    projectId: string,
  ): NonNullable<VsstResolvedContext['versions']>[number] {
    const remapValue = (value: unknown): unknown => {
      if (Array.isArray(value)) return value.map(remapValue)
      if (!value || typeof value !== 'object') return value
      const record = value as Record<string, unknown>
      const out: Record<string, unknown> = {}
      for (const [key, entry] of Object.entries(record)) {
        if (key === 'surveyId' && typeof entry === 'string') {
          out[key] = surveyId
        } else if (
          key === 'fileId' &&
          typeof entry === 'string' &&
          fileIdMap[entry]
        ) {
          out[key] = fileIdMap[entry].newFileId
        } else if (key === 'path' && typeof entry === 'string') {
          const match = /\/imgset-([^/]+)\//.exec(entry)
          const newSetId = match ? imageSetIdMap[match[1]] : undefined
          if (newSetId) {
            out[key] =
              generateImageSetBasePath(newSetId, {
                projectId,
                surveyId,
                fileContext: 'survey',
              }) + '/edited.jpg'
          } else {
            out[key] = entry
          }
        } else {
          out[key] = remapValue(entry)
        }
      }
      return out
    }

    const survey = remapValue({
      ...version.data.survey,
      _id: surveyId,
    }) as Record<string, unknown>
    return {
      ...version,
      data: {
        survey,
        languages: remapValue(
          version.data.languages,
        ) as typeof version.data.languages,
        participantAttribute: remapValue(
          version.data.participantAttribute,
        ) as typeof version.data.participantAttribute,
        participantAttributeLanguages: remapValue(
          version.data.participantAttributeLanguages,
        ) as typeof version.data.participantAttributeLanguages,
      },
    }
  }

  private async persistVersions({
    versions,
    surveyId,
    userId,
    context,
  }: {
    versions: NonNullable<VsstResolvedContext['versions']>
    surveyId: string
    userId: string
    context: DataSourceContext
  }): Promise<void> {
    if (!this.repoSurveyVersion || !this.repoSurveyVersionData) return
    const idMap = new Map<string, string>()
    for (const version of versions) {
      idMap.set(version._id, genUniqueId())
    }
    const settingSurvey = new SettingSurvey()
    const payloadsByStateHash = new Map<string, SurveyVersionData>()

    for (const version of versions) {
      const newVersionId = idMap.get(version._id)!
      const languages = (version.data.languages ?? []).map((language) => ({
        ...language,
        contentHash: generateSurveyLanguageHash({ data: language.data }),
      }))
      const participantAttribute = version.data.participantAttribute
        ? {
            ...version.data.participantAttribute,
            contentHash: generateParticipantAttributeStructureHash(
              version.data.participantAttribute.attributes,
            ),
          }
        : null
      const participantAttributeLanguages = (
        version.data.participantAttributeLanguages ?? []
      ).map((language) => ({
        ...language,
        contentHash: generateParticipantAttributeLanguageHash(
          language.data as Record<
            string,
            { label?: string; description?: string }
          >,
        ),
      }))
      const stateHash = generateSurveyStateHash({
        survey: version.data.survey,
        languages,
        participantAttribute,
        participantAttributeLanguages,
      })
      const contentHash = generateSurveyContentHash(
        {
          survey: version.data.survey,
          languages,
          participantAttribute,
          participantAttributeLanguages,
        },
        settingSurvey,
      )
      const provenance: SurveyVersionProvenance | null = version.provenance
        ? {
            source: version.provenance.source,
            provider: version.provenance.provider ?? null,
            model: version.provenance.model ?? null,
          }
        : null
      const createdAt = this.dateOrNow(version.createdAt)
      const updatedAt = this.dateOrNow(version.updatedAt ?? version.createdAt)
      const closedAt = version.closedAt
        ? this.dateOrNow(version.closedAt)
        : null
      const record = new SurveyVersion({
        _id: newVersionId,
        surveyId,
        createdById: userId,
        kind: version.kind,
        pinned: version.pinned ?? false,
        label: version.label ?? null,
        notes: version.notes ?? null,
        contentHash,
        stateHash,
        sourceVersionId: version.sourceVersionId
          ? (idMap.get(version.sourceVersionId) ?? null)
          : null,
        publishSnapshotId: null,
        sessionKey: null,
        provenance,
        createdAt,
        updatedAt,
        closedAt,
      })
      await this.repoSurveyVersion.insertOne(record, { context })
      if (!payloadsByStateHash.has(stateHash)) {
        const payload = new SurveyVersionData({
          _id: genUniqueId(),
          surveyId,
          stateHash,
          survey: version.data.survey,
          languages,
          participantAttribute,
          participantAttributeLanguages,
          createdAt,
          updatedAt,
        })
        await this.repoSurveyVersionData.insertOne(payload, { context })
        payloadsByStateHash.set(stateHash, payload)
      }

      if (this.repoFile) {
        const fileIds = new Set<string>()
        const visit = (value: unknown): void => {
          if (Array.isArray(value)) {
            value.forEach(visit)
            return
          }
          if (!value || typeof value !== 'object') return
          for (const [key, entry] of Object.entries(value)) {
            if (key === 'fileId' && typeof entry === 'string') {
              fileIds.add(entry)
            } else {
              visit(entry)
            }
          }
        }
        visit(version.data.survey)
        visit(languages)
        for (const fileId of fileIds) {
          try {
            await FileReference.addFileReference(
              this.repoFile,
              fileId,
              'surveyVersion',
              newVersionId,
              context,
            )
          } catch {
            // Missing/restored file is reported by the import warnings elsewhere.
          }
        }
      }
    }
  }

  private dateOrNow(value: unknown): Date {
    const parsed = value ? new Date(value as string) : null
    return parsed && !Number.isNaN(parsed.getTime()) ? parsed : new Date()
  }

  /**
   * Writes happen after the survey transaction commits, not inside it — a
   * template-write failure does not roll back the already-persisted survey,
   * matching the existing precedent for publications on the .vssa import path.
   */
  private async persistEmailTemplates(
    templates: ResolvedEmailTemplate[],
    surveyId: string,
    dsContext: DataSourceContext,
  ): Promise<void> {
    for (const template of templates) {
      const filter = {
        surveyId,
        type: template.type,
        lang: template.lang,
      }
      const existing = await this.repoEmailTemplate.findOne(filter, {
        context: dsContext,
      })

      if (existing) {
        await this.repoEmailTemplate.updateOne(
          filter,
          {
            $set: {
              subject: template.subject,
              body: template.body,
              updatedAt: new Date(),
            },
          },
          { context: dsContext },
        )
      } else {
        await this.repoEmailTemplate.create(
          {
            surveyId,
            type: template.type,
            lang: template.lang,
            subject: template.subject,
            body: template.body,
          },
          { context: dsContext },
        )
      }
    }
  }

  /**
   * Copies each new (non-dedup, non-resurrect) file's bytes from its temp
   * archive location to its final storage path. Returns the `newFileId`s
   * whose archive entry could not be located (`getBinaryS3Key` came back
   * empty) — the caller must not create a `File` record for these, since
   * without a copy that record would point at a path that was never
   * written. See the `uploadBinaryFiles` counterpart in
   * `SurveyPublicationEntityHandler/VsspImportPersister.ts` for the same
   * pattern applied to per-publication images and response files.
   */
  private async uploadBinaryFiles(
    fileResolutions: FileResolution[],
    parsedData: EntityParsedData,
    dsContext: DataSourceContext,
  ): Promise<Set<string>> {
    const unrestoredFileIds = new Set<string>()
    const adaptor =
      this.storageConfig && this.repoFile
        ? createStorageAdaptor(this.storageConfig)
        : null

    for (const r of fileResolutions ?? []) {
      if (r.existingFileId && r.resurrect && this.repoFile) {
        await this.repoFile.updateOne(
          { _id: r.existingFileId },
          { $set: { deletedAt: null } },
          { context: dsContext },
        )
        continue
      }
      if (r.existingFileId || !r.manifestEntry) continue
      if (!ALLOWED_FILE_MIME_TYPES.includes(r.manifestEntry.mimeType)) {
        unrestoredFileIds.add(r.newFileId)
        continue
      }
      if (!adaptor) continue
      const tempKey = parsedData.getBinaryS3Key(
        r.manifestEntry.archiveEntryPath,
      )
      if (!tempKey) {
        unrestoredFileIds.add(r.newFileId)
        continue
      }
      await adaptor.copyObject({
        Bucket: this.storageConfig.publicBucket,
        Key: r.newFilePath,
        CopySource: `${this.storageConfig.privateBucket}/${tempKey}`,
        ContentType: r.manifestEntry.mimeType,
      })
    }

    return unrestoredFileIds
  }

  private buildFileIdMap(
    fileResolutions: FileResolution[],
  ): Record<string, { newFileId: string; newFilePath: string }> {
    const fileIdMap: Record<
      string,
      { newFileId: string; newFilePath: string }
    > = {}
    for (const r of fileResolutions ?? []) {
      if (r.manifestEntry?.fileId) {
        fileIdMap[r.manifestEntry.fileId] = {
          newFileId: r.newFileId,
          newFilePath: r.newFilePath,
        }
      }
    }
    return fileIdMap
  }

  private remapLanguageImages(
    languages: ResolvedSurveyLanguage[],
    fileIdMap: Record<string, { newFileId: string; newFilePath: string }>,
    imageSetIdMap: Record<string, string>,
    surveyId: string,
    projectId: string,
  ): ResolvedSurveyLanguage[] {
    const hasRemap =
      Object.keys(fileIdMap).length > 0 || Object.keys(imageSetIdMap).length > 0

    if (!hasRemap) return languages

    return languages.map((lang) => {
      const answerOptions = lang.data?.answerOptions
      if (!answerOptions) return lang

      const remappedOptions: Record<string, SurveyLanguageAnswerOptionEntry> =
        {}
      for (const [answerId, option] of Object.entries(answerOptions)) {
        if (!option.image) {
          remappedOptions[answerId] = option
          continue
        }

        let remappedImage: SurveyAnswerOptionImageValue = { ...option.image }

        if (remappedImage.fileId && fileIdMap[remappedImage.fileId]) {
          remappedImage = {
            ...remappedImage,
            fileId: fileIdMap[remappedImage.fileId].newFileId,
          }
        }

        if (remappedImage.path) {
          const match = /\/imgset-([^/]+)\//.exec(remappedImage.path)
          if (match) {
            const newSetId = imageSetIdMap[match[1]]
            if (newSetId) {
              const newBase = generateImageSetBasePath(newSetId, {
                projectId,
                surveyId,
                fileContext: 'survey',
              })
              remappedImage = {
                ...remappedImage,
                path: newBase + '/edited.jpg',
              }
            }
          }
        }

        remappedOptions[answerId] = { ...option, image: remappedImage }
      }

      return {
        ...lang,
        data: { ...lang.data, answerOptions: remappedOptions },
      }
    })
  }
}

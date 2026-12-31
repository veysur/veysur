import { Readable } from 'stream'

import { ServerErrorBadRequest } from '@datacapy/server'
import { SurveyLanguageData } from 'veysur-common'

import {
  EntityEmbeddedFileManifestEntry,
  EntityParsedData,
} from '../../EntityHandlerInterface'
import { FormatHandlerInterface } from '../../format/FormatHandlerInterface'
import { ArchiveReader } from '../../format/ArchiveReader'
import { normalizePublishSnapshotFields } from '../SurveyPublicationEntityHandler/legacySnapshotFields'
import {
  RawJson,
  ResponseFileManifestEntry,
  StructuralSurveyJson,
} from '../SurveyPublicationEntityHandler/types'
import {
  EmailTemplateEntry,
  ImportedSurveyVersion,
  VsstParticipantAttribute,
} from '../SurveyEntityHandler/types'
import { readSurveyVersions } from '../util/surveyVersionArchive'

export type VssaSnapshotBundle = {
  snapshot: RawJson | null
  snapshotData: RawJson | null
}

export type VssaPublicationBundle = {
  publicationId: string
  publication: RawJson
  publishSnapshotId: string
  responseBatchKeys: string[]
}

export type VssaParsedData = {
  surveyData: {
    version: string
    survey: StructuralSurveyJson
    sections: RawJson[]
    elements: RawJson[]
  }
  surveyLanguages: Array<{ languageCode: string; data: SurveyLanguageData }>
  participantAttributes: VsstParticipantAttribute[]
  emailTemplates: EmailTemplateEntry[]
  snapshotBundles: Map<string, VssaSnapshotBundle>
  snapshotLanguagesMap: Map<string, RawJson[]>
  publications: VssaPublicationBundle[]
  embeddedFileEntries: EntityEmbeddedFileManifestEntry[]
  responseFileEntries: ResponseFileManifestEntry[]
  versions: ImportedSurveyVersion[]
  parsedData: EntityParsedData
  cleanup: () => Promise<void>
}

export class VssaImportParser {
  async parse(
    stream: Readable,
    formatHandler: FormatHandlerInterface,
    context?: { importFileId?: string },
  ): Promise<VssaParsedData> {
    const reader = (await formatHandler.parse(stream, context)) as ArchiveReader

    const surveyData =
      reader.getJson<VssaParsedData['surveyData']>('survey.json')
    if (!surveyData) {
      await reader.cleanup()
      throw new ServerErrorBadRequest({
        message: 'Missing survey.json in .vssa archive',
      })
    }

    let embeddedFileEntries: EntityEmbeddedFileManifestEntry[] = []
    const manifest = reader.getJson<{
      version: string
      files: EntityEmbeddedFileManifestEntry[]
    }>('files/manifest.json')
    if (manifest) {
      embeddedFileEntries = manifest.files ?? []
    }

    let responseFileEntries: ResponseFileManifestEntry[] = []
    const legacyResponseManifest = reader.getJson<{
      version: string
      files: ResponseFileManifestEntry[]
    }>('files/response-manifest.json')
    if (legacyResponseManifest) {
      // Archives exported before per-bucket manifests were introduced.
      responseFileEntries = legacyResponseManifest.files ?? []
    } else {
      const responseManifestKeys = reader
        .listEntries()
        .filter(
          (name) =>
            name.startsWith('files/response-manifest-') &&
            name.endsWith('.json'),
        )
        .sort()
      for (const key of responseManifestKeys) {
        const bucketManifest = reader.getJson<{
          version: string
          files: ResponseFileManifestEntry[]
        }>(key)
        if (bucketManifest) {
          responseFileEntries.push(...(bucketManifest.files ?? []))
        }
      }
    }

    const snapshots = new Map<string, RawJson>()
    const snapshotDataMap = new Map<string, RawJson>()
    const publicationMap = new Map<string, RawJson>()
    const responseBatchKeysMap = new Map<string, string[]>()
    const surveyLanguages: Array<{
      languageCode: string
      data: SurveyLanguageData
    }> = []
    const snapshotLanguagesMap = new Map<string, RawJson[]>()
    const participantAttributes: VsstParticipantAttribute[] = []
    const emailTemplates: EmailTemplateEntry[] = []

    for (const name of reader.listEntries()) {
      if (name.startsWith('snapshots/') && name.endsWith('.json')) {
        const publishSnapshotId = name.slice(
          'snapshots/'.length,
          -'.json'.length,
        )
        const data = reader.getJson<RawJson>(name)
        if (data)
          snapshots.set(publishSnapshotId, normalizePublishSnapshotFields(data))
      } else if (name.startsWith('snapshotData/') && name.endsWith('.json')) {
        const publishSnapshotId = name.slice(
          'snapshotData/'.length,
          -'.json'.length,
        )
        const data = reader.getJson<RawJson>(name)
        if (data)
          snapshotDataMap.set(
            publishSnapshotId,
            normalizePublishSnapshotFields(data),
          )
      } else if (name.startsWith('publications/') && name.endsWith('.json')) {
        const publicationId = name.slice(
          'publications/'.length,
          -'.json'.length,
        )
        const data = reader.getJson<RawJson>(name)
        if (data)
          publicationMap.set(
            publicationId,
            normalizePublishSnapshotFields(data),
          )
      } else if (name.startsWith('responses/') && name.endsWith('.json')) {
        const parts = name
          .slice('responses/'.length, -'.json'.length)
          .split('/')
        if (parts.length === 2 && parts[1].startsWith('batch-')) {
          if (!responseBatchKeysMap.has(parts[0]))
            responseBatchKeysMap.set(parts[0], [])
          responseBatchKeysMap.get(parts[0])!.push(name)
        }
      } else if (
        name.startsWith('surveyLanguages/') &&
        name.endsWith('.json')
      ) {
        const data = reader.getJson<{
          languageCode: string
          data: SurveyLanguageData
        }>(name)
        if (data) surveyLanguages.push(data)
      } else if (
        name.startsWith('participantAttributes/') &&
        name.endsWith('.json')
      ) {
        const data = reader.getJson<VsstParticipantAttribute>(name)
        if (data) participantAttributes.push(data)
      } else if (name.startsWith('templates/') && name.endsWith('.json')) {
        const data = reader.getJson<EmailTemplateEntry>(name)
        if (data) emailTemplates.push(data)
      } else if (
        (name.startsWith('publishSnapshotLanguages/') ||
          name.startsWith('surveyLanguageSnapshots/')) &&
        name.endsWith('.json')
      ) {
        // LEGACY READ PATH: old .vssa archives stored this under
        // surveyLanguageSnapshots/. Remove in a future release.
        const prefix = name.startsWith('publishSnapshotLanguages/')
          ? 'publishSnapshotLanguages/'
          : 'surveyLanguageSnapshots/'
        const parts = name.slice(prefix.length, -'.json'.length).split('/')
        if (parts.length === 2) {
          const [publishSnapshotId] = parts
          const data = reader.getJson<RawJson>(name)
          if (data) {
            if (!snapshotLanguagesMap.has(publishSnapshotId))
              snapshotLanguagesMap.set(publishSnapshotId, [])
            snapshotLanguagesMap
              .get(publishSnapshotId)
              .push(normalizePublishSnapshotFields(data))
          }
        }
      }
    }

    const snapshotBundles = new Map<string, VssaSnapshotBundle>()
    for (const [publishSnapshotId, snapshot] of snapshots) {
      snapshotBundles.set(publishSnapshotId, {
        snapshot,
        snapshotData: snapshotDataMap.get(publishSnapshotId) ?? null,
      })
    }
    for (const [publishSnapshotId, snapshotData] of snapshotDataMap) {
      if (!snapshotBundles.has(publishSnapshotId)) {
        snapshotBundles.set(publishSnapshotId, { snapshot: null, snapshotData })
      }
    }

    const publications: VssaPublicationBundle[] = []
    for (const [publicationId, publication] of publicationMap) {
      const publishSnapshotId = publication.publishSnapshotId?.toString() ?? ''
      const responseBatchKeys = (
        responseBatchKeysMap.get(publicationId) ?? []
      ).sort()
      publications.push({
        publicationId,
        publication,
        publishSnapshotId,
        responseBatchKeys,
      })
    }

    return {
      surveyData,
      surveyLanguages,
      participantAttributes,
      emailTemplates,
      snapshotBundles,
      snapshotLanguagesMap,
      publications,
      embeddedFileEntries,
      responseFileEntries,
      versions: readSurveyVersions(reader),
      parsedData: reader,
      cleanup: () => reader.cleanup(),
    }
  }
}

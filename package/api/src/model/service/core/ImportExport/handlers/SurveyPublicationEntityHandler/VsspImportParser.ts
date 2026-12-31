import { Readable } from 'stream'

import { ServerErrorBadRequest } from '@datacapy/server'

import { EntityEmbeddedFileManifestEntry } from '../../EntityHandlerInterface'
import { FormatHandlerInterface } from '../../format/FormatHandlerInterface'
import { ArchiveReader } from '../../format/ArchiveReader'
import { normalizePublishSnapshotFields } from './legacySnapshotFields'
import { RawJson, ResponseFileManifestEntry, VsspParsedBundle } from './types'

export class VsspImportParser {
  async parse(
    input: Readable,
    formatHandler: FormatHandlerInterface,
    context?: { importFileId?: string },
  ): Promise<VsspParsedBundle> {
    const reader = (await formatHandler.parse(input, context)) as ArchiveReader

    // LEGACY READ PATH: older archives used `surveySnapshot*` filenames and
    // `snapshotId` fields. Remove both in a future release.
    const readCurrentOrLegacy = <T>(
      current: string,
      legacy: string,
    ): T | null =>
      reader.getJson<T>(current) ?? reader.getJson<T>(legacy) ?? null

    const snapshotData = readCurrentOrLegacy<RawJson>(
      'publishSnapshotData.json',
      'surveySnapshotData.json',
    )
    if (!snapshotData) {
      await reader.cleanup()
      throw new ServerErrorBadRequest({
        message:
          'Missing required file in VSP: publishSnapshotData.json (or legacy surveySnapshotData.json)',
      })
    }

    if (!reader.getJson('surveyPublication.json')) {
      await reader.cleanup()
      throw new ServerErrorBadRequest({
        message: 'Missing required file in VSP: surveyPublication.json',
      })
    }

    const publication = normalizePublishSnapshotFields(
      reader.getJson<RawJson>('surveyPublication.json'),
    )
    const normalizedSnapshotData = normalizePublishSnapshotFields(snapshotData)
    const snapshot = normalizePublishSnapshotFields(
      readCurrentOrLegacy<RawJson>(
        'publishSnapshot.json',
        'surveySnapshot.json',
      ),
    )
    const publishSnapshotLanguages = (
      readCurrentOrLegacy<RawJson[]>(
        'publishSnapshotLanguages.json',
        'surveyLanguageSnapshots.json',
      ) ?? []
    ).map(normalizePublishSnapshotFields)
    const publishSnapshotParticipantAttribute = normalizePublishSnapshotFields(
      readCurrentOrLegacy<RawJson>(
        'publishSnapshotParticipantAttribute.json',
        'surveyParticipantAttributeSnapshot.json',
      ),
    )
    const publishSnapshotParticipantAttributeLanguages = (
      readCurrentOrLegacy<RawJson[]>(
        'publishSnapshotParticipantAttributeLanguages.json',
        'surveyParticipantAttributeLanguageSnapshots.json',
      ) ?? []
    ).map(normalizePublishSnapshotFields)

    const responseBatchKeys = reader
      .listEntries()
      .filter(
        (name) => name.startsWith('responses/batch-') && name.endsWith('.json'),
      )
      .sort()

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

    return {
      publication,
      snapshotData: normalizedSnapshotData,
      snapshot,
      publishSnapshotLanguages,
      publishSnapshotParticipantAttribute,
      publishSnapshotParticipantAttributeLanguages,
      responseBatchKeys,
      embeddedFileEntries,
      responseFileEntries,
      parsedData: reader,
    }
  }
}

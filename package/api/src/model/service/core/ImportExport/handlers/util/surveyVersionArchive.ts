import { ServerErrorBadRequest } from '@datacapy/server'
import {
  SurveyVersion,
  SurveyVersionData,
  SurveyVersionKind,
  SurveyVersionProvenance,
} from 'veysur-common'

import { ArchiveReader } from '../../format/ArchiveReader'
import {
  ImportedSurveyVersion,
  SurveyVersionArchiveRecord,
} from '../SurveyEntityHandler/types'

export const SURVEY_VERSION_ARCHIVE_FORMAT = 'surveyVersions'
export const SURVEY_VERSION_ARCHIVE_VERSION = '1.0'
export const SURVEY_VERSION_ARCHIVE_DIR = 'versions'
export const SURVEY_VERSION_MANIFEST = `${SURVEY_VERSION_ARCHIVE_DIR}/manifest.json`

function archiveProvenance(
  provenance: SurveyVersionProvenance | null | undefined,
): SurveyVersionArchiveRecord['provenance'] {
  if (!provenance) return null
  return {
    source: provenance.source,
    provider: provenance.provider ?? null,
    model: provenance.model ?? null,
  }
}

export function serializeSurveyVersionRecord(
  version: SurveyVersion,
  data: SurveyVersionData,
): SurveyVersionArchiveRecord {
  return {
    _id: version._id,
    kind: version.kind,
    stateHash: version.stateHash,
    pinned: version.pinned ?? false,
    label: version.label ?? null,
    notes: version.notes ?? null,
    createdAt: version.createdAt,
    updatedAt: version.updatedAt,
    closedAt: version.closedAt ?? null,
    sourceVersionId: version.sourceVersionId ?? null,
    provenance: archiveProvenance(version.provenance),
    data: {
      survey: data.survey,
      languages: data.languages ?? [],
      participantAttribute: data.participantAttribute ?? null,
      participantAttributeLanguages: data.participantAttributeLanguages ?? [],
    },
  }
}

export function buildSurveyVersionArchiveFiles(
  records: SurveyVersionArchiveRecord[],
): Array<{ filename: string; content: string }> {
  if (records.length === 0) return []
  const files = records.map((record) => ({
    filename: `${SURVEY_VERSION_ARCHIVE_DIR}/${record._id}.json`,
    content: JSON.stringify(record, null, 2),
  }))
  files.unshift({
    filename: SURVEY_VERSION_MANIFEST,
    content: JSON.stringify(
      {
        format: SURVEY_VERSION_ARCHIVE_FORMAT,
        version: SURVEY_VERSION_ARCHIVE_VERSION,
        versions: records.map((record) => ({
          _id: record._id,
          filename: `${SURVEY_VERSION_ARCHIVE_DIR}/${record._id}.json`,
          kind: record.kind,
          pinned: record.pinned ?? false,
          label: record.label,
          notes: record.notes,
          createdAt: record.createdAt,
          updatedAt: record.updatedAt,
          closedAt: record.closedAt,
          sourceVersionId: record.sourceVersionId,
          provenance: record.provenance,
        })),
      },
      null,
      2,
    ),
  })
  return files
}

const VALID_KINDS: ReadonlySet<string> = new Set([
  'editSession',
  'agentTurn',
  'publish',
  'import',
  'restore',
  'manual',
])

export function readSurveyVersions(
  reader: ArchiveReader,
): ImportedSurveyVersion[] {
  const hasVersionEntries = reader
    .listEntries()
    .some((name) => name.startsWith(`${SURVEY_VERSION_ARCHIVE_DIR}/`))
  const manifest = reader.getJson<{
    format?: string
    version?: string
    versions?: Array<{ filename?: string }>
  }>(SURVEY_VERSION_MANIFEST)

  if (!manifest) {
    if (hasVersionEntries) {
      throw new ServerErrorBadRequest({
        message:
          'Archive contains versions/ entries without versions/manifest.json',
      })
    }
    return []
  }
  if (manifest.format !== SURVEY_VERSION_ARCHIVE_FORMAT) {
    throw new ServerErrorBadRequest({
      message: `Unsupported versions archive format: ${manifest.format}`,
    })
  }
  if (manifest.version !== SURVEY_VERSION_ARCHIVE_VERSION) {
    throw new ServerErrorBadRequest({
      message: `Unsupported versions archive version: ${manifest.version}`,
    })
  }

  const entries: ImportedSurveyVersion[] = []
  for (const manifestEntry of manifest.versions ?? []) {
    const filename = manifestEntry.filename
    if (
      !filename ||
      !filename.startsWith(`${SURVEY_VERSION_ARCHIVE_DIR}/`) ||
      !filename.endsWith('.json')
    ) {
      throw new ServerErrorBadRequest({
        message: `Invalid version entry filename: ${filename}`,
      })
    }
    const record = reader.getJson<SurveyVersionArchiveRecord>(filename)
    if (!record) {
      throw new ServerErrorBadRequest({
        message: `Missing version entry: ${filename}`,
      })
    }
    if (!VALID_KINDS.has(record.kind)) {
      throw new ServerErrorBadRequest({
        message: `Invalid version kind in ${filename}: ${record.kind}`,
      })
    }
    entries.push({
      _id: record._id,
      kind: record.kind as SurveyVersionKind,
      stateHash: record.stateHash,
      pinned: record.pinned ?? false,
      label: record.label ?? null,
      notes: record.notes ?? null,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
      closedAt: record.closedAt ?? null,
      sourceVersionId: record.sourceVersionId ?? null,
      provenance: record.provenance
        ? {
            source: record.provenance.source,
            provider: record.provenance.provider ?? null,
            model: record.provenance.model ?? null,
          }
        : null,
      data: {
        survey: record.data.survey,
        languages: record.data.languages ?? [],
        participantAttribute: record.data.participantAttribute ?? null,
        participantAttributeLanguages:
          record.data.participantAttributeLanguages ?? [],
      },
    })
  }
  return entries
}

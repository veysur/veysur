import { ArchiveReader } from '../../format/ArchiveReader'
import { S3Adaptor } from 's3-adaptor'
import { SurveyVersion, SurveyVersionData } from 'veysur-common'

import {
  buildSurveyVersionArchiveFiles,
  readSurveyVersions,
  SURVEY_VERSION_MANIFEST,
  serializeSurveyVersionRecord,
} from './surveyVersionArchive'

describe('surveyVersionArchive', () => {
  const version = new SurveyVersion({
    _id: 'ver-1',
    surveyId: 'survey-1',
    createdById: 'user-1',
    kind: 'agentTurn',
    label: 'Agent edit',
    notes: 'note',
    contentHash: 'a'.repeat(64),
    stateHash: 'b'.repeat(64),
    sessionKey: 'secret-client',
    provenance: {
      source: 'agent',
      provider: 'hosted',
      model: 'model-x',
      correlationId: 'conversation-1',
    },
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    closedAt: null,
  })
  const data = new SurveyVersionData({
    _id: 'data-1',
    surveyId: 'survey-1',
    stateHash: 'b'.repeat(64),
    survey: { _id: 'survey-1' },
    languages: [],
    participantAttribute: null,
    participantAttributeLanguages: [],
  })

  test('writes one JSON per version and a manifest without actor or conversation ids', () => {
    const files = buildSurveyVersionArchiveFiles([
      serializeSurveyVersionRecord(version, data),
    ])
    expect(files.map((file) => file.filename)).toEqual([
      SURVEY_VERSION_MANIFEST,
      'versions/ver-1.json',
    ])
    const versionJson = files[1].content
    expect(versionJson).toContain('model-x')
    expect(versionJson).not.toContain('user-1')
    expect(versionJson).not.toContain('secret-client')
    expect(versionJson).not.toContain('conversation-1')
    const manifest = JSON.parse(files[0].content)
    expect(manifest).toMatchObject({
      format: 'surveyVersions',
      version: '1.0',
    })
  })

  test('reads versions back from the archive', () => {
    const files = buildSurveyVersionArchiveFiles([
      serializeSurveyVersionRecord(version, data),
    ])
    const reader = new ArchiveReader({} as S3Adaptor, 'bucket')
    for (const file of files)
      reader.setJson(file.filename, JSON.parse(file.content))

    const versions = readSurveyVersions(reader)
    expect(versions).toHaveLength(1)
    expect(versions[0]).toMatchObject({
      _id: 'ver-1',
      kind: 'agentTurn',
      label: 'Agent edit',
      provenance: { source: 'agent', provider: 'hosted', model: 'model-x' },
    })
  })

  test('rejects versions entries without a manifest', () => {
    const reader = new ArchiveReader({} as S3Adaptor, 'bucket')
    reader.setJson('versions/ver-1.json', { _id: 'ver-1' })
    expect(() => readSurveyVersions(reader)).toThrow('versions/manifest.json')
  })
})

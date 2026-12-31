import type { S3Adaptor } from 's3-adaptor'

import { ArchiveReader } from '../../format/ArchiveReader'
import type { FormatHandlerInterface } from '../../format/FormatHandlerInterface'
import { VsspImportParser } from './VsspImportParser'
import type { ResponseFileManifestEntry } from './types'

function makeEntry(fileId: string, bucket: string): ResponseFileManifestEntry {
  return {
    fileId,
    filename: `${fileId}.pdf`,
    s3Key: `files/response/${fileId}.pdf`,
    mimeType: 'application/pdf',
    hash: null,
    size: 10,
    bucket,
    archiveEntryPath: `files/response/${bucket}/${fileId}.pdf`,
  }
}

describe('VsspImportParser — response file manifest discovery', () => {
  let parser: VsspImportParser
  let reader: ArchiveReader

  beforeEach(() => {
    parser = new VsspImportParser()
    reader = new ArchiveReader({} as S3Adaptor, 'bucket')
    reader.setJson('surveyPublication.json', { _id: 'pub-1' })
    reader.setJson('publishSnapshotData.json', {})
  })

  function makeFormatHandler(): FormatHandlerInterface {
    return {
      format: 'vssp',
      extensions: ['.vssp'],
      serialize: jest.fn(),
      parse: jest.fn().mockResolvedValue(reader),
      getFilename: jest.fn(),
      getMimeType: jest.fn(),
    }
  }

  test('reads legacy archive filenames and normalises snapshotId fields', async () => {
    reader = new ArchiveReader({} as S3Adaptor, 'bucket')
    reader.setJson('surveyPublication.json', {
      _id: 'pub-legacy',
      snapshotId: 'snap-legacy',
    })
    reader.setJson('surveySnapshotData.json', {
      _id: 'data-legacy',
      snapshotId: 'snap-legacy',
      survey: { _id: 'survey-1' },
    })
    reader.setJson('surveySnapshot.json', {
      _id: 'snap-legacy',
      snapshotId: 'snap-legacy',
      contentHash: 'a'.repeat(64),
    })
    reader.setJson('surveyLanguageSnapshots.json', [
      { _id: 'lang-1', snapshotId: 'snap-legacy', languageCode: 'en' },
    ])
    reader.setJson('surveyParticipantAttributeSnapshot.json', {
      _id: 'attr-1',
      snapshotId: 'snap-legacy',
      attributes: [],
    })
    reader.setJson('surveyParticipantAttributeLanguageSnapshots.json', [
      { _id: 'attr-lang-1', snapshotId: 'snap-legacy', languageCode: 'en' },
    ])

    const result = await parser.parse(undefined as never, makeFormatHandler())

    expect(result.publication).toMatchObject({
      publishSnapshotId: 'snap-legacy',
    })
    expect(result.publication).not.toHaveProperty('snapshotId')
    expect(result.snapshotData).toMatchObject({
      publishSnapshotId: 'snap-legacy',
    })
    expect(result.snapshot).toMatchObject({ publishSnapshotId: 'snap-legacy' })
    expect(result.publishSnapshotLanguages[0]).toMatchObject({
      publishSnapshotId: 'snap-legacy',
    })
    expect(result.publishSnapshotParticipantAttribute).toMatchObject({
      publishSnapshotId: 'snap-legacy',
    })
    expect(
      result.publishSnapshotParticipantAttributeLanguages?.[0],
    ).toMatchObject({ publishSnapshotId: 'snap-legacy' })
  })

  test('merges entries from multiple per-bucket manifests', async () => {
    reader.setJson('files/response-manifest-001.json', {
      version: '1.0',
      files: [makeEntry('file-a', '001'), makeEntry('file-b', '001')],
    })
    reader.setJson('files/response-manifest-042.json', {
      version: '1.0',
      files: [makeEntry('file-c', '042')],
    })

    const result = await parser.parse(undefined as never, makeFormatHandler())

    expect(result.responseFileEntries.map((e) => e.fileId).sort()).toEqual([
      'file-a',
      'file-b',
      'file-c',
    ])
  })

  test('falls back to a legacy single response-manifest.json for older archives', async () => {
    reader.setJson('files/response-manifest.json', {
      version: '1.0',
      files: [makeEntry('legacy-file', '000')],
    })
    // A legacy archive never has per-bucket manifest keys alongside it.

    const result = await parser.parse(undefined as never, makeFormatHandler())

    expect(result.responseFileEntries.map((e) => e.fileId)).toEqual([
      'legacy-file',
    ])
  })

  test('returns an empty array when no response files were exported', async () => {
    const result = await parser.parse(undefined as never, makeFormatHandler())

    expect(result.responseFileEntries).toEqual([])
  })
})

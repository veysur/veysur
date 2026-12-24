import { Readable } from 'stream'

import { findUnexpectedContentTypes } from './storageContentTypeAudit'

describe('findUnexpectedContentTypes', () => {
  test('reports disallowed types from every page', async () => {
    const types: Record<string, string> = {
      'a.png': 'image/png',
      'b.png': 'text/html',
      'c.json': 'application/json',
      'd.svg': 'image/svg+xml',
    }
    const page = (keys: string[], IsTruncated: boolean) => ({
      Contents: keys.map((Key) => ({
        Key,
        Size: 1,
        LastModified: new Date(),
      })),
      IsTruncated,
    })
    const adaptor = {
      listObjects: jest
        .fn()
        .mockResolvedValueOnce(page(['a.png', 'b.png'], true))
        .mockResolvedValueOnce(page(['c.json', 'd.svg'], false)),
      getObject: jest.fn(async ({ Key }: { Key: string }) => ({
        Body: Readable.from(''),
        ContentType: types[Key],
      })),
    }

    const found = await findUnexpectedContentTypes(adaptor, 'pub')

    expect(found).toEqual([
      { key: 'b.png', contentType: 'text/html' },
      { key: 'd.svg', contentType: 'image/svg+xml' },
    ])
    expect(adaptor.listObjects).toHaveBeenLastCalledWith(
      expect.objectContaining({ StartAfter: 'b.png' }),
    )
  })
})

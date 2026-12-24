import type { Readable } from 'stream'
import { ALLOWED_FILE_MIME_TYPES } from 'veysur-common'
import type { createStorageAdaptor } from 'common'

// Written by the server itself (embedded survey artefacts)
const SERVER_CONTENT_TYPES = ['application/json']

export async function findUnexpectedContentTypes(
  adaptor: Pick<
    ReturnType<typeof createStorageAdaptor>,
    'listObjects' | 'getObject'
  >,
  bucket: string,
): Promise<Array<{ key: string; contentType: string }>> {
  const allowed = [...ALLOWED_FILE_MIME_TYPES, ...SERVER_CONTENT_TYPES]
  const found: Array<{ key: string; contentType: string }> = []
  let startAfter: string | undefined

  do {
    const page = await adaptor.listObjects({
      Bucket: bucket,
      MaxKeys: 1000,
      StartAfter: startAfter,
    })
    for (const { Key } of page.Contents) {
      const object = await adaptor.getObject({ Bucket: bucket, Key })
      ;(object.Body as Readable).destroy()
      const contentType = object.ContentType ?? 'none'
      if (!allowed.includes(contentType)) {
        found.push({ key: Key, contentType })
      }
    }
    startAfter = page.IsTruncated
      ? page.Contents[page.Contents.length - 1]?.Key
      : undefined
  } while (startAfter)

  return found
}

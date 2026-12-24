/**
 * Read-only: lists public-bucket objects whose stored content type is not an
 * allowed upload type, so an operator can review them. Changes nothing.
 *
 *   node dist/script/storage-content-type-audit.js
 */
import { createStorageAdaptor } from 'common'
import { app as appConfig } from 'config/default'

import { findUnexpectedContentTypes } from './storageContentTypeAudit'

async function main(): Promise<void> {
  const { s3 } = appConfig
  const adaptor = createStorageAdaptor({
    ...s3,
    type: s3.type as 'local' | 's3',
  })

  const found = await findUnexpectedContentTypes(adaptor, s3.publicBucket)
  for (const { key, contentType } of found) {
    console.log(`${contentType}\t${key}`)
  }
  console.log(`${found.length} object(s) with an unexpected content type`)
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})

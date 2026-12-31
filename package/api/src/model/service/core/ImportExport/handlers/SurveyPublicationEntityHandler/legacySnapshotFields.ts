/**
 * Older `.vssp` and `.vssa` archives called the publish snapshot id `snapshotId`.
 * Normalise those fields on read so imported documents match the current model.
 *
 * LEGACY READ PATH: remove this in a future release together with the legacy
 * archive filenames accepted by VsspImportParser and VssaImportParser.
 */
export function normalizePublishSnapshotFields<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((entry) => normalizePublishSnapshotFields(entry)) as T
  }
  if (!value || typeof value !== 'object') return value

  const record = value as Record<string, unknown>
  for (const key of Object.keys(record)) {
    if (key === 'snapshotId') continue
    record[key] = normalizePublishSnapshotFields(record[key])
  }
  if (Object.prototype.hasOwnProperty.call(record, 'snapshotId')) {
    if (record.publishSnapshotId === undefined) {
      record.publishSnapshotId = record.snapshotId
    }
    delete record.snapshotId
  }
  return value
}

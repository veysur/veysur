import type { tagsSchema as t } from '@datacapy/schema'

import type { SurveyDocument } from './SurveyDocument'

/**
 * A published survey as stored: the survey document with the snapshot's ids.
 *
 * @schema publishSnapshotData construct=PublishSnapshotData strict
 */
export interface PublishSnapshotDataDocument {
  _id: string & t.Required & t.MaxLength<17>
  publishSnapshotId: string & t.Required & t.MaxLength<17>
  survey?: SurveyDocument
}

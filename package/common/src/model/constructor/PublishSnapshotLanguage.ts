import { SchemaConstructor } from '@datacapy/schema'
import type { tagsSchema as t } from '@datacapy/schema'

import type { SurveyLanguageData } from './SurveyLanguage'
import { SchemaPublishSnapshotLanguage } from './PublishSnapshotLanguage.schema'

type InternalId = string & t.MaxLength<17>
type Hash = string & t.MinLength<64> & t.MaxLength<64>

/** @schema publishSnapshotLanguage construct=PublishSnapshotLanguage strict */
export interface PublishSnapshotLanguageFields {
  _id: InternalId & t.Required & t.InitFn<'genUniqueId'>
  publishSnapshotId: InternalId & t.Required
  surveyId: InternalId & t.Required
  languageCode: string & t.Required & t.MaxLength<2>
  contentHash: Hash & t.Required
  data: SurveyLanguageData &
    t.Required &
    t.Init<t.EmptyObject> &
    t.NonStrict &
    t.Opaque
  createdAt: Date & t.Default<'now'>
  updatedAt: Date & t.Default<'now'>
}

/** Fields come from the generated {@link SchemaPublishSnapshotLanguage}. */
export class PublishSnapshotLanguage extends SchemaConstructor.from(
  SchemaPublishSnapshotLanguage,
) {}

export default PublishSnapshotLanguage

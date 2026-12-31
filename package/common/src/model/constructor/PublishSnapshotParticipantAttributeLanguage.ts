import { SchemaConstructor } from '@datacapy/schema'
import type { tagsSchema as t } from '@datacapy/schema'

import type { SurveyParticipantAttributeLanguageData } from './SurveyParticipantAttributeLanguage'
import { SchemaPublishSnapshotParticipantAttributeLanguage } from './PublishSnapshotParticipantAttributeLanguage.schema'

type InternalId = string & t.MaxLength<17>
type Hash = string & t.MinLength<64> & t.MaxLength<64>

/** @schema publishSnapshotParticipantAttributeLanguage construct=PublishSnapshotParticipantAttributeLanguage strict */
export interface PublishSnapshotParticipantAttributeLanguageFields {
  _id: InternalId & t.Required & t.InitFn<'genUniqueId'>
  publishSnapshotId: InternalId & t.Required
  surveyId: InternalId & t.Required
  languageCode: string & t.Required & t.MaxLength<2>
  data: Record<string, SurveyParticipantAttributeLanguageData> &
    t.Default<t.EmptyObject> &
    t.NonStrict &
    t.Opaque
  contentHash: Hash & t.Required
  createdAt: Date & t.Default<'now'>
  updatedAt: Date & t.Default<'now'>
}

/** Fields come from the generated {@link SchemaPublishSnapshotParticipantAttributeLanguage}. */
export class PublishSnapshotParticipantAttributeLanguage extends SchemaConstructor.from(
  SchemaPublishSnapshotParticipantAttributeLanguage,
) {}

export default PublishSnapshotParticipantAttributeLanguage

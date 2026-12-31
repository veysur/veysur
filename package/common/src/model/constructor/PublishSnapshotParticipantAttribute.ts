import { SchemaConstructor } from '@datacapy/schema'
import type { tagsSchema as t } from '@datacapy/schema'

import type { SurveyParticipantAttributeDefinition } from './SurveyParticipantAttribute'
import { SchemaPublishSnapshotParticipantAttribute } from './PublishSnapshotParticipantAttribute.schema'

type InternalId = string & t.MaxLength<17>
type Hash = string & t.MinLength<64> & t.MaxLength<64>

/** @schema publishSnapshotParticipantAttribute construct=PublishSnapshotParticipantAttribute strict */
export interface PublishSnapshotParticipantAttributeFields {
  _id: InternalId & t.Required & t.InitFn<'genUniqueId'>
  publishSnapshotId: InternalId & t.Required
  surveyId: InternalId & t.Required
  attributes: SurveyParticipantAttributeDefinition[] &
    t.Default<t.EmptyArray> &
    t.Opaque
  contentHash: Hash & t.Required
  createdAt: Date & t.Default<'now'>
  updatedAt: Date & t.Default<'now'>
}

/** Fields come from the generated {@link SchemaPublishSnapshotParticipantAttribute}. */
export class PublishSnapshotParticipantAttribute extends SchemaConstructor.from(
  SchemaPublishSnapshotParticipantAttribute,
) {}

export default PublishSnapshotParticipantAttribute

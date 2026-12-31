// Generated from PublishSnapshotParticipantAttribute.ts by datacapy-gen. Do not edit.
// cspell:disable
import { Schema, SchemaBuilder as sb } from '@datacapy/schema'
import type { AssertSchema } from '@datacapy/schema'
import type { PublishSnapshotParticipantAttributeFields } from './PublishSnapshotParticipantAttribute'
import { initialisers } from '../schema/registry'

export class SchemaPublishSnapshotParticipantAttribute extends Schema.from(
  sb
    .schema('publishSnapshotParticipantAttribute')
    .construct('PublishSnapshotParticipantAttribute')
    .strict()
    .shape({
      _id: sb.string().required().init(initialisers.genUniqueId).maxLength(17),
      publishSnapshotId: sb.string().required().maxLength(17),
      surveyId: sb.string().required().maxLength(17),
      attributes: sb
        .array()
        .as<
          NonNullable<
            PublishSnapshotParticipantAttributeFields['attributes']
          >[number]
        >()
        .default([]),
      contentHash: sb.string().required().minLength(64).maxLength(64),
      createdAt: sb.date().default('now'),
      updatedAt: sb.date().default('now'),
    }),
) {}

const _checkSchemaPublishSnapshotParticipantAttribute: AssertSchema<
  SchemaPublishSnapshotParticipantAttribute,
  PublishSnapshotParticipantAttributeFields
> = true
void _checkSchemaPublishSnapshotParticipantAttribute

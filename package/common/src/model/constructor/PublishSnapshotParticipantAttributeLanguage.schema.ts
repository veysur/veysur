// Generated from PublishSnapshotParticipantAttributeLanguage.ts by datacapy-gen. Do not edit.
// cspell:disable
import { Schema, SchemaBuilder as sb } from '@datacapy/schema'
import type { AssertSchema } from '@datacapy/schema'
import type { PublishSnapshotParticipantAttributeLanguageFields } from './PublishSnapshotParticipantAttributeLanguage'
import { initialisers } from '../schema/registry'

export class SchemaPublishSnapshotParticipantAttributeLanguage extends Schema.from(
  sb
    .schema('publishSnapshotParticipantAttributeLanguage')
    .construct('PublishSnapshotParticipantAttributeLanguage')
    .strict()
    .shape({
      _id: sb.string().required().init(initialisers.genUniqueId).maxLength(17),
      publishSnapshotId: sb.string().required().maxLength(17),
      surveyId: sb.string().required().maxLength(17),
      languageCode: sb.string().required().maxLength(2),
      data: sb
        .object()
        .as<
          NonNullable<PublishSnapshotParticipantAttributeLanguageFields['data']>
        >()
        .default({})
        .strict(false),
      contentHash: sb.string().required().minLength(64).maxLength(64),
      createdAt: sb.date().default('now'),
      updatedAt: sb.date().default('now'),
    }),
) {}

const _checkSchemaPublishSnapshotParticipantAttributeLanguage: AssertSchema<
  SchemaPublishSnapshotParticipantAttributeLanguage,
  PublishSnapshotParticipantAttributeLanguageFields
> = true
void _checkSchemaPublishSnapshotParticipantAttributeLanguage

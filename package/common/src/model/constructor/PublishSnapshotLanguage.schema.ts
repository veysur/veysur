// Generated from PublishSnapshotLanguage.ts by datacapy-gen. Do not edit.
// cspell:disable
import { Schema, SchemaBuilder as sb } from '@datacapy/schema'
import type { AssertSchema } from '@datacapy/schema'
import type { PublishSnapshotLanguageFields } from './PublishSnapshotLanguage'
import { initialisers } from '../schema/registry'

export class SchemaPublishSnapshotLanguage extends Schema.from(
  sb
    .schema('publishSnapshotLanguage')
    .construct('PublishSnapshotLanguage')
    .strict()
    .shape({
      _id: sb.string().required().init(initialisers.genUniqueId).maxLength(17),
      publishSnapshotId: sb.string().required().maxLength(17),
      surveyId: sb.string().required().maxLength(17),
      languageCode: sb.string().required().maxLength(2),
      contentHash: sb.string().required().minLength(64).maxLength(64),
      data: sb
        .object()
        .as<NonNullable<PublishSnapshotLanguageFields['data']>>()
        .required()
        .init({})
        .strict(false),
      createdAt: sb.date().default('now'),
      updatedAt: sb.date().default('now'),
    }),
) {}

const _checkSchemaPublishSnapshotLanguage: AssertSchema<
  SchemaPublishSnapshotLanguage,
  PublishSnapshotLanguageFields
> = true
void _checkSchemaPublishSnapshotLanguage

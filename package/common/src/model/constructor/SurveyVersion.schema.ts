// Generated from SurveyVersion.ts by datacapy-gen. Do not edit.
// cspell:disable
import { Schema, SchemaBuilder as sb } from '@datacapy/schema'
import type { AssertSchema } from '@datacapy/schema'
import type { SurveyVersionFields } from './SurveyVersion'
import { initialisers } from '../schema/registry'

export class SchemaSurveyVersion extends Schema.from(
  sb
    .schema('surveyVersion')
    .construct('SurveyVersion')
    .strict()
    .shape({
      _id: sb.string().required().init(initialisers.genUniqueId).maxLength(17),
      surveyId: sb.string().required().maxLength(17),
      createdById: sb.string().required().maxLength(17),
      kind: sb
        .string()
        .required()
        .default('manual')
        .inArray([
          'import',
          'editSession',
          'agentTurn',
          'publish',
          'restore',
          'manual',
        ]),
      pinned: sb.boolean().default(false),
      label: sb.string().default(null).maxLength(255),
      notes: sb.string().default(null).maxLength(4000),
      contentHash: sb.string().required().minLength(64).maxLength(64),
      stateHash: sb.string().required().minLength(64).maxLength(64),
      sourceVersionId: sb.string().default(null).maxLength(17),
      publishSnapshotId: sb.string().default(null).maxLength(17),
      sessionKey: sb.string().default(null).maxLength(128),
      provenance: sb
        .object()
        .as<NonNullable<SurveyVersionFields['provenance']>>()
        .default(null)
        .strict(false)
        .nullable(),
      createdAt: sb.date().default('now'),
      updatedAt: sb.date().default('now'),
      closedAt: sb.date().default(null),
      createdBy: sb
        .object({
          _id: sb.string().required(),
          nameFirst: sb.string().nullable(),
          nameLast: sb.string().nullable(),
        })
        .relation(),
    }),
) {}

const _checkSchemaSurveyVersion: AssertSchema<
  SchemaSurveyVersion,
  SurveyVersionFields
> = true
void _checkSchemaSurveyVersion

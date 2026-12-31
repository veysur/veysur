// Generated from SurveyWriteRequest.ts by datacapy-gen. Do not edit.
// cspell:disable
import { Schema, SchemaBuilder as sb } from '@datacapy/schema'
import type { AssertSchema } from '@datacapy/schema'
import type { SurveyWriteRequestFields } from './SurveyWriteRequest'
import { initialisers } from '../schema/registry'

export class SchemaSurveyWriteRequest extends Schema.from(
  sb
    .schema('surveyWriteRequest')
    .construct('SurveyWriteRequest')
    .strict()
    .shape({
      _id: sb.string().required().init(initialisers.genUniqueId).maxLength(17),
      surveyId: sb.string().required().maxLength(17),
      requestedById: sb.string().required().maxLength(17),
      idempotencyKey: sb.string().required().maxLength(128),
      baseVersionId: sb.string().default(null).maxLength(17),
      resultVersionId: sb.string().default(null).maxLength(17),
      status: sb
        .string()
        .required()
        .default('proposed')
        .inArray(['failed', 'proposed', 'applied', 'rejected']),
      operations: sb
        .array()
        .as<NonNullable<SurveyWriteRequestFields['operations']>[number]>()
        .default([]),
      capabilities: sb
        .array()
        .as<NonNullable<SurveyWriteRequestFields['capabilities']>[number]>()
        .default([]),
      requiresConfirmation: sb.boolean().default(false),
      confirmedAt: sb.date().default(null),
      preview: sb
        .object()
        .as<NonNullable<SurveyWriteRequestFields['preview']>>()
        .required()
        .strict(false)
        .nullable(),
      provenance: sb
        .object()
        .as<NonNullable<SurveyWriteRequestFields['provenance']>>()
        .default(null)
        .strict(false)
        .nullable(),
      error: sb.string().default(null).maxLength(2000),
      createdAt: sb.date().default('now'),
      updatedAt: sb.date().default('now'),
      appliedAt: sb.date().default(null),
    }),
) {}

const _checkSchemaSurveyWriteRequest: AssertSchema<
  SchemaSurveyWriteRequest,
  SurveyWriteRequestFields
> = true
void _checkSchemaSurveyWriteRequest

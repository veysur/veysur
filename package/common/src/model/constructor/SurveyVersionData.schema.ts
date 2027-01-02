// Generated from SurveyVersionData.ts by datacapy-gen. Do not edit.
// cspell:disable
import { Schema, SchemaBuilder as sb } from '@datacapy/schema'
import type { AssertSchema } from '@datacapy/schema'
import type { SurveyVersionDataFields } from './SurveyVersionData'
import { initialisers } from '../schema/registry'

export class SchemaSurveyVersionData extends Schema.from(
  sb
    .schema('surveyVersionData')
    .construct('SurveyVersionData')
    .strict()
    .shape({
      _id: sb.string().required().init(initialisers.genUniqueId).maxLength(17),
      surveyId: sb.string().required().maxLength(17),
      stateHash: sb.string().required().minLength(64).maxLength(64),
      survey: sb
        .object()
        .as<NonNullable<SurveyVersionDataFields['survey']>>()
        .required()
        .strict(false),
      languages: sb
        .array()
        .as<NonNullable<SurveyVersionDataFields['languages']>[number]>()
        .default([]),
      participantAttribute: sb
        .object()
        .as<NonNullable<SurveyVersionDataFields['participantAttribute']>>()
        .default(null)
        .strict(false)
        .nullable(),
      participantAttributeLanguages: sb
        .array()
        .as<
          NonNullable<
            SurveyVersionDataFields['participantAttributeLanguages']
          >[number]
        >()
        .default([]),
      createdAt: sb.date().default('now'),
      updatedAt: sb.date().default('now'),
    }),
) {}

const _checkSchemaSurveyVersionData: AssertSchema<
  SchemaSurveyVersionData,
  SurveyVersionDataFields
> = true
void _checkSchemaSurveyVersionData

import { SchemaConstructor } from '@datacapy/schema'
import type { tagsSchema as t } from '@datacapy/schema'

import type { SurveyLanguageData } from './SurveyLanguage'
import type { SurveyParticipantAttributeDefinition } from './SurveyParticipantAttribute'
import type { SurveyParticipantAttributeLanguageData } from './SurveyParticipantAttributeLanguage'
import { SchemaSurveyVersionData } from './SurveyVersionData.schema'

type InternalId = string & t.MaxLength<17>
type Hash = string & t.MinLength<64> & t.MaxLength<64>

export interface SurveyVersionLanguageRecord {
  languageCode: string
  contentHash: string
  data: SurveyLanguageData
}

export interface SurveyVersionParticipantAttributeRecord {
  attributes: SurveyParticipantAttributeDefinition[]
  contentHash: string
}

export interface SurveyVersionParticipantAttributeLanguageRecord {
  languageCode: string
  contentHash: string
  data: Record<string, SurveyParticipantAttributeLanguageData>
}

/** @schema surveyVersionData construct=SurveyVersionData strict */
export interface SurveyVersionDataFields {
  _id: InternalId & t.Required & t.InitFn<'genUniqueId'>
  surveyId: InternalId & t.Required
  stateHash: Hash & t.Required
  survey: Record<string, unknown> & t.Required & t.NonStrict & t.Opaque
  languages: SurveyVersionLanguageRecord[] & t.Default<t.EmptyArray> & t.Opaque
  participantAttribute:
    | (SurveyVersionParticipantAttributeRecord &
        t.Default<null> &
        t.NonStrict &
        t.Opaque)
    | null
  participantAttributeLanguages: SurveyVersionParticipantAttributeLanguageRecord[] &
    t.Default<t.EmptyArray> &
    t.Opaque
  createdAt: Date & t.Default<'now'>
  updatedAt: Date & t.Default<'now'>
}

/** Fields come from the generated {@link SchemaSurveyVersionData}. */
export class SurveyVersionData extends SchemaConstructor.from(
  SchemaSurveyVersionData,
) {}

export default SurveyVersionData

import { Service, ServerErrorNotFound } from '@datacapy/server'
import { DataSourceContext } from '@datacapy/om'
import {
  SettingSurvey,
  Survey,
  SurveyLanguage,
  SurveyParticipantAttributeDefinition,
  SurveyVersionLanguageRecord,
  SurveyVersionParticipantAttributeLanguageRecord,
  SurveyVersionParticipantAttributeRecord,
  mergeSurveyLanguageIntoSurvey,
} from 'veysur-common'
import {
  generateParticipantAttributeLanguageHash,
  generateParticipantAttributeStructureHash,
  generateSurveyContentHash,
  generateSurveyLanguageHash,
  generateSurveyStateHash,
} from 'veysur-common/util/generateSurveyHash'
import type { ParticipantAttributeLanguageDoc } from 'veysur-common'
import type {
  RepoPublishSnapshotData,
  RepoPublishSnapshotLanguage,
  RepoPublishSnapshotParticipantAttribute,
  RepoPublishSnapshotParticipantAttributeLanguage,
  RepoSettingSurvey,
  RepoSurvey,
  RepoSurveyLanguage,
  RepoSurveyParticipantAttribute,
  RepoSurveyParticipantAttributeLanguage,
} from 'model'

export interface SurveyState {
  survey: Record<string, unknown>
  languages: SurveyVersionLanguageRecord[]
  participantAttribute: SurveyVersionParticipantAttributeRecord | null
  participantAttributeLanguages: SurveyVersionParticipantAttributeLanguageRecord[]
  contentHash: string
  stateHash: string
}

export interface ComparableSurveyState {
  survey: Survey
  participantAttributes: SurveyParticipantAttributeDefinition[]
  participantAttributeLanguages: ParticipantAttributeLanguageDoc[]
}

export async function loadSettingSurvey(
  service: Service,
  context: DataSourceContext,
): Promise<SettingSurvey> {
  const settingSurvey = await service
    .getRepo<RepoSettingSurvey>('settingSurvey')
    .findOne({}, { context })
  return settingSurvey ? new SettingSurvey(settingSurvey) : new SettingSurvey()
}

/** Load the live draft state: survey with elements/sections, languages and participant attributes. */
export async function loadSurveyState(
  service: Service,
  surveyId: string,
  context: DataSourceContext,
): Promise<SurveyState> {
  const repoSurvey = service.getRepo<RepoSurvey>('survey')
  const survey = await repoSurvey.findOne(
    { _id: surveyId },
    { context, populate: { elements: true, sections: true } },
  )
  if (!survey) {
    throw new ServerErrorNotFound('Survey not found')
  }
  const sortedSurvey = survey.applySortOrder()
  const settingSurvey = await loadSettingSurvey(service, context)

  const [languages, participantAttribute, attributeLanguageDocs] =
    await Promise.all([
      service
        .getRepo<RepoSurveyLanguage>('surveyLanguage')
        .find({ surveyId }, { context }),
      service
        .getRepo<RepoSurveyParticipantAttribute>('surveyParticipantAttribute')
        .findOne({ surveyId }, { context }),
      service
        .getRepo<RepoSurveyParticipantAttributeLanguage>(
          'surveyParticipantAttributeLanguage',
        )
        .find({ surveyId }, { context }),
    ])

  return buildSurveyState({
    survey: sortedSurvey,
    settingSurvey,
    languages,
    participantAttribute,
    attributeLanguageDocs,
  })
}

/** Load a publish snapshot as a version-shaped state, for comparing against versions. */
export async function loadPublishSnapshotState(
  service: Service,
  surveyId: string,
  publishSnapshotId: string,
  context: DataSourceContext,
): Promise<SurveyState> {
  const snapshotData = await service
    .getRepo<RepoPublishSnapshotData>('publishSnapshotData')
    .findOne({ publishSnapshotId }, { context })
  if (!snapshotData?.survey) {
    throw new ServerErrorNotFound('Publish snapshot data not found')
  }

  const [
    settingSurvey,
    languages,
    participantAttribute,
    attributeLanguageDocs,
  ] = await Promise.all([
    loadSettingSurvey(service, context),
    service
      .getRepo<RepoPublishSnapshotLanguage>('publishSnapshotLanguage')
      .find({ publishSnapshotId }, { context }),
    service
      .getRepo<RepoPublishSnapshotParticipantAttribute>(
        'publishSnapshotParticipantAttribute',
      )
      .findOne({ publishSnapshotId }, { context }),
    service
      .getRepo<RepoPublishSnapshotParticipantAttributeLanguage>(
        'publishSnapshotParticipantAttributeLanguage',
      )
      .find({ publishSnapshotId }, { context }),
  ])

  const survey = new Survey(snapshotData.survey)
  return buildSurveyState({
    survey:
      survey._id === surveyId
        ? survey
        : new Survey({ ...survey, _id: surveyId }),
    settingSurvey,
    languages,
    participantAttribute,
    attributeLanguageDocs,
  })
}

function buildSurveyState({
  survey,
  settingSurvey,
  languages,
  participantAttribute,
  attributeLanguageDocs,
}: {
  survey: Survey
  settingSurvey: SettingSurvey
  languages: Array<{ languageCode: string; data: unknown }>
  participantAttribute: {
    attributes?: SurveyParticipantAttributeDefinition[]
  } | null
  attributeLanguageDocs: Array<{ languageCode: string; data: unknown }>
}): SurveyState {
  const sortedLanguages = [...languages].sort((a, b) =>
    a.languageCode.localeCompare(b.languageCode),
  )
  const sortedAttributeLanguages = [...attributeLanguageDocs].sort((a, b) =>
    a.languageCode.localeCompare(b.languageCode),
  )

  const languageRecords: SurveyVersionLanguageRecord[] = sortedLanguages.map(
    (language) => ({
      languageCode: language.languageCode,
      contentHash: generateSurveyLanguageHash({
        languageCode: language.languageCode,
        data: language.data,
      } as SurveyLanguage),
      data: language.data as SurveyVersionLanguageRecord['data'],
    }),
  )

  const attributeDefinitions = participantAttribute?.attributes ?? []
  const participantAttributeRecord: SurveyVersionParticipantAttributeRecord | null =
    participantAttribute
      ? {
          attributes: attributeDefinitions,
          contentHash:
            generateParticipantAttributeStructureHash(attributeDefinitions),
        }
      : null

  const attributeLanguageRecords: SurveyVersionParticipantAttributeLanguageRecord[] =
    sortedAttributeLanguages.map((language) => ({
      languageCode: language.languageCode,
      contentHash: generateParticipantAttributeLanguageHash(
        language.data as Record<
          string,
          { label?: string; description?: string }
        >,
      ),
      data: language.data as SurveyVersionParticipantAttributeLanguageRecord['data'],
    }))

  const surveyRecord = JSON.parse(JSON.stringify(survey)) as Record<
    string,
    unknown
  >
  const contentHash = generateSurveyContentHash(
    {
      survey,
      languages: languageRecords,
      participantAttribute: participantAttributeRecord,
      participantAttributeLanguages: attributeLanguageRecords,
    },
    settingSurvey,
  )
  const stateHash = generateSurveyStateHash({
    survey: surveyRecord,
    languages: languageRecords,
    participantAttribute: participantAttributeRecord,
    participantAttributeLanguages: attributeLanguageRecords,
  })

  return {
    survey: surveyRecord,
    languages: languageRecords,
    participantAttribute: participantAttributeRecord,
    participantAttributeLanguages: attributeLanguageRecords,
    contentHash,
    stateHash,
  }
}

export function stateToComparableSurvey(
  state: SurveyState,
  settingSurvey: SettingSurvey,
  options: { publishPrep?: boolean } = {},
): ComparableSurveyState {
  const survey = new Survey(state.survey)
  const merged =
    state.languages.length > 0
      ? mergeSurveyLanguageIntoSurvey(
          survey,
          state.languages.map((language) => ({
            languageCode: language.languageCode,
            data: language.data,
          })),
        )
      : survey
  return {
    survey:
      options.publishPrep === false
        ? merged
        : merged.publishPrep(settingSurvey),
    participantAttributes: state.participantAttribute?.attributes ?? [],
    participantAttributeLanguages: state.participantAttributeLanguages.map(
      (language) => ({
        languageCode: language.languageCode,
        data: language.data,
      }),
    ),
  }
}

import { useAuthdQuery } from 'hook/useAuthdQuery'
import {
  Survey,
  SurveyParticipantAttributeLanguageData,
  SurveyVersion,
  mergeSurveyLanguageIntoSurvey,
} from 'veysur-common'

import { getSurveyVersionApi } from 'appAdmin/component/Survey'
import { KEY_STATE_SURVEY_VERSION } from 'appAdmin/common'

export function useSurveyVersionGet(
  surveyId: string | undefined,
  versionId: string | undefined,
  enabled = true,
) {
  const { data, isLoading, isError, error, refetch } = useAuthdQuery({
    enabled: Boolean(surveyId && versionId && enabled),
    queryKey: [KEY_STATE_SURVEY_VERSION, surveyId, versionId],
    queryFn: async () => {
      if (!surveyId || !versionId) throw new Error('Invalid version')
      return getSurveyVersionApi().get(surveyId, versionId)
    },
  })

  const versionData = data?.versionData
  const hasContent = Boolean(versionData?.survey)
  const surveyData = versionData?.survey
  const languages = versionData?.languages ?? []

  const survey = hasContent
    ? mergeSurveyLanguageIntoSurvey(new Survey(surveyData), languages)
    : null

  const participantAttributes =
    versionData?.participantAttribute?.attributes ?? []
  const participantAttributeLanguages =
    versionData?.participantAttributeLanguages ?? []

  const participantAttributesByLanguage = participantAttributeLanguages.reduce<
    Record<string, Record<string, SurveyParticipantAttributeLanguageData>>
  >((accumulator, record) => {
    accumulator[record.languageCode] = record.data
    return accumulator
  }, {})

  return {
    version: data?.version ? new SurveyVersion(data.version) : null,
    survey,
    languages,
    participantAttributes,
    participantAttributesByLanguage,
    hasContent,
    isMissingData: !isLoading && !isError && Boolean(data) && !hasContent,
    isLoading,
    isError,
    error: error instanceof Error ? error.message : null,
    refetch,
  }
}

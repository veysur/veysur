import { useAuthdQuery } from 'hook/useAuthdQuery'
import { getSurveyVersionApi } from 'appAdmin/component/Survey'

export function useSurveyVersionCompareWithCurrent(
  surveyId: string | undefined,
  versionId: string | undefined,
) {
  const { data, isLoading, error, refetch } = useAuthdQuery({
    enabled: !!surveyId && !!versionId,
    queryKey: ['surveyVersionCompareWithCurrent', surveyId, versionId],
    queryFn: async () => {
      if (!surveyId || !versionId) throw new Error('Invalid version')
      return getSurveyVersionApi().compareWithCurrent(surveyId, versionId)
    },
  })
  return {
    comparison: data?.comparison ?? null,
    version: data?.version ?? null,
    current: data?.current ?? null,
    isLoading,
    error: error instanceof Error ? error.message : null,
    refetch,
  }
}

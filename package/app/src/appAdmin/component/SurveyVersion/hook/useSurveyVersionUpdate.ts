import { useProjectDomain } from 'appAdmin/hook'
import {
  KEY_STATE_SURVEY_VERSION,
  KEY_STATE_SURVEY_VERSION_LIST,
} from 'appAdmin/common'
import { getSurveyVersionApi } from 'appAdmin/component/Survey'
import { useInvalidatingMutation } from 'hook'

export function useSurveyVersionUpdate(
  surveyId: string | undefined,
  versionId: string | undefined,
) {
  const project = useProjectDomain()
  const mutation = useInvalidatingMutation({
    mutationFn: async (data: {
      label?: string | null
      notes?: string | null
      pinned?: boolean
    }) => {
      if (!project?._id || !surveyId || !versionId) {
        throw new Error('Project, survey, or version not found')
      }
      return getSurveyVersionApi().update(surveyId, versionId, data)
    },
    invalidateKeys: [
      [KEY_STATE_SURVEY_VERSION_LIST, surveyId],
      [KEY_STATE_SURVEY_VERSION, surveyId, versionId],
    ],
  })
  return {
    updateVersion: mutation.mutateAsync,
    isLoading: mutation.isPending,
    error: mutation.error?.message ?? null,
    reset: mutation.reset,
  }
}

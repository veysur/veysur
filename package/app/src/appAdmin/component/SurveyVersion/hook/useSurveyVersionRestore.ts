import { useProjectDomain } from 'appAdmin/hook'
import {
  KEY_STATE_SURVEY_EDITING,
  KEY_STATE_SURVEY_VERSION,
  KEY_STATE_SURVEY_VERSION_LIST,
  KEY_STATE_PUBLICATION_HAS_CHANGES,
} from 'appAdmin/common'
import { getSurveyVersionApi } from 'appAdmin/component/Survey'
import { useInvalidatingMutation } from 'hook'

export function useSurveyVersionRestore(
  surveyId: string | undefined,
  versionId: string | undefined,
) {
  const project = useProjectDomain()
  const mutation = useInvalidatingMutation({
    mutationFn: async () => {
      if (!project?._id || !surveyId || !versionId) {
        throw new Error('Project, survey, or version not found')
      }
      return getSurveyVersionApi().restore(surveyId, versionId)
    },
    invalidateKeys: [
      [KEY_STATE_SURVEY_VERSION_LIST, surveyId],
      [KEY_STATE_SURVEY_VERSION, surveyId],
      [KEY_STATE_SURVEY_EDITING, surveyId],
      [KEY_STATE_PUBLICATION_HAS_CHANGES, surveyId],
    ],
  })
  return {
    restoreVersion: mutation.mutateAsync,
    isLoading: mutation.isPending,
    error: mutation.error?.message ?? null,
    reset: mutation.reset,
  }
}

import { SurveyResponse } from 'veysur-common'
import { PropsOf } from '@datacapy/schema'

import { useProjectDomain } from 'appAdmin/hook'
import { useInvalidatingMutation } from 'hook'

import { getSurveyResponseApi } from '../registry'
import { surveyResponseQueryKeys } from './surveyResponseQueryKeys'

export function useSurveyResponseCreate(
  surveyId: string,
  publishSnapshotId: string,
  publicationId?: string,
) {
  const project = useProjectDomain()

  const mutation = useInvalidatingMutation({
    mutationFn: async (data: Partial<PropsOf<SurveyResponse>>) => {
      if (!project?._id || !surveyId || !publishSnapshotId) {
        throw new Error('Project, survey, or snapshot not found')
      }

      const result = await getSurveyResponseApi().create(
        surveyId,
        publishSnapshotId,
        data,
        publicationId,
      )

      return new SurveyResponse(result)
    },
    invalidateKeys: (data) =>
      surveyResponseQueryKeys({
        surveyId,
        publishSnapshotId,
        publicationId: data.publicationId,
      }),
  })

  return {
    surveyResponseCreate: mutation.mutateAsync,
    isLoading: mutation.isPending,
    error: mutation.error?.message ?? null,
  }
}

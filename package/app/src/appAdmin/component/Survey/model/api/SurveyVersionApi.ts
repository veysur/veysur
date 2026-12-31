import {
  SurveyVersion,
  SurveyVersionKind,
  SurveyVersionPinnedReason,
  SurveyVersionParticipantAttributeLanguageRecord,
  SurveyVersionParticipantAttributeRecord,
  SurveyComparisonResult,
  SurveyVersionLanguageRecord,
} from 'veysur-common'
import { PropsOf } from '@datacapy/schema'

import { Api, ErrorRest } from 'model'

export interface SurveyVersionListFilters {
  kind?: SurveyVersionKind | ''
  search?: string
  actorId?: string
  pinnedOnly?: boolean
}

export interface SurveyVersionListApiResponse {
  versions: Array<
    PropsOf<SurveyVersion> & {
      pinnedReason?: SurveyVersionPinnedReason
    }
  >
  versionCount: number
  retention?: {
    thinAfterDays: number
    retentionDays: number
  }
}

export interface SurveyVersionApiResponse {
  version: PropsOf<SurveyVersion> & {
    pinnedReason?: SurveyVersionPinnedReason
  }
  versionData?: {
    _id: string
    surveyId: string
    versionId: string
    survey: Record<string, unknown>
    languages: SurveyVersionLanguageRecord[]
    participantAttribute?: SurveyVersionParticipantAttributeRecord | null
    participantAttributeLanguages?: SurveyVersionParticipantAttributeLanguageRecord[]
  }
}

export interface SurveyVersionCompareApiResponse {
  versionA: {
    _id: string
    kind: SurveyVersionKind
    label: string | null
    notes: string | null
    createdAt: Date
  }
  versionB: {
    _id: string
    kind: SurveyVersionKind
    label: string | null
    notes: string | null
    createdAt: Date
  }
  comparison: SurveyComparisonResult
}

export interface SurveyVersionCompareCurrentApiResponse {
  version: {
    _id: string
    kind: SurveyVersionKind
    label: string | null
    notes: string | null
    createdAt: Date
  }
  current: {
    _id: string
    name: string
    updatedAt: Date
  }
  comparison: SurveyComparisonResult
}

export class SurveyVersionApi extends Api {
  async getAll(
    surveyId: string,
    page = 1,
    perPage = 20,
    filters: SurveyVersionListFilters = {},
  ): Promise<SurveyVersionListApiResponse> {
    try {
      return await this.getClient().get<SurveyVersionListApiResponse>(
        `/survey-version/${surveyId}`,
        {
          params: {
            page,
            perPage,
            ...(filters.kind ? { kind: filters.kind } : {}),
            ...(filters.search ? { search: filters.search } : {}),
            ...(filters.actorId ? { actorId: filters.actorId } : {}),
            ...(filters.pinnedOnly ? { pinnedOnly: filters.pinnedOnly } : {}),
          },
        },
      )
    } catch (error) {
      throw ErrorRest.fromRequestError(error as Error)
    }
  }

  async get(
    surveyId: string,
    versionId: string,
  ): Promise<SurveyVersionApiResponse> {
    try {
      return await this.getClient().get<SurveyVersionApiResponse>(
        `/survey-version/${surveyId}/${versionId}`,
      )
    } catch (error) {
      throw ErrorRest.fromRequestError(error as Error)
    }
  }

  async update(
    surveyId: string,
    versionId: string,
    data: {
      label?: string | null
      notes?: string | null
      pinned?: boolean
    },
  ): Promise<SurveyVersionApiResponse> {
    try {
      return await this.getClient().patch<SurveyVersionApiResponse>(
        `/survey-version/${surveyId}/${versionId}`,
        data,
      )
    } catch (error) {
      throw ErrorRest.fromRequestError(error as Error)
    }
  }

  async compareWithCurrent(
    surveyId: string,
    versionId: string,
  ): Promise<SurveyVersionCompareCurrentApiResponse> {
    try {
      return await this.getClient().get<SurveyVersionCompareCurrentApiResponse>(
        `/survey-version/${surveyId}/compare-with-current/${versionId}`,
      )
    } catch (error) {
      throw ErrorRest.fromRequestError(error as Error)
    }
  }

  async compare(
    surveyId: string,
    versionIdA: string,
    versionIdB: string,
  ): Promise<SurveyVersionCompareApiResponse> {
    try {
      return await this.getClient().get<SurveyVersionCompareApiResponse>(
        `/survey-version/${surveyId}/compare/${versionIdA}/${versionIdB}`,
      )
    } catch (error) {
      throw ErrorRest.fromRequestError(error as Error)
    }
  }

  async restore(
    surveyId: string,
    versionId: string,
  ): Promise<{
    version: PropsOf<SurveyVersion>
    restoredFrom: string
    previousVersionId?: string | null
  }> {
    try {
      return await this.getClient().post(
        `/survey-version/${surveyId}/${versionId}/restore`,
        {},
      )
    } catch (error) {
      throw ErrorRest.fromRequestError(error as Error)
    }
  }
}

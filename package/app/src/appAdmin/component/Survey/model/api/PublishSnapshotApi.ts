import {
  PublishSnapshotData,
  PublishSnapshot,
  SurveyComparisonResult,
  MergeOptions,
  MergeResult,
} from 'veysur-common'
import { PropsOf } from '@datacapy/schema'

import { Api, ErrorRest } from 'model'

export interface PublishSnapshotApiResponse {
  snapshot: PropsOf<PublishSnapshot>
  snapshotData?: PropsOf<PublishSnapshotData>
  // Other response properties may be added here later
}

export interface PublishSnapshotPublishedApiResponse {
  snapshot: PropsOf<PublishSnapshot>
  snapshotData: null
}

export interface PublishSnapshotListApiResponse {
  snapshots: PublishSnapshot[]
  snapshotCount: number
}

export interface SurveyComparisonApiResponse {
  snapshot: {
    _id: string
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

export class PublishSnapshotApi extends Api {
  async getAll(
    surveyId: string,
    page: number = 1,
    perPage: number = 20,
  ): Promise<PublishSnapshotListApiResponse> {
    try {
      return await this.getClient().get<PublishSnapshotListApiResponse>(
        `/publish-snapshot/${surveyId}`,
        {
          params: {
            page,
            perPage,
          },
        },
      )
    } catch (error) {
      throw ErrorRest.fromRequestError(error as Error)
    }
  }

  async deleteMany(
    surveyId: string,
    publishSnapshotIds: string[],
  ): Promise<void> {
    try {
      await this.getClient().post(`/publish-snapshot/${surveyId}/delete-many`, {
        publishSnapshotIds,
      })
    } catch (error) {
      throw ErrorRest.fromRequestError(error as Error)
    }
  }

  async update(
    surveyId: string,
    publishSnapshotId: string,
    data: { label?: string | null; notes?: string | null },
  ): Promise<PublishSnapshotApiResponse> {
    try {
      return await this.getClient().patch<PublishSnapshotApiResponse>(
        `/publish-snapshot/${surveyId}/${publishSnapshotId}`,
        data,
      )
    } catch (error) {
      throw ErrorRest.fromRequestError(error as Error)
    }
  }

  async get(
    surveyId: string,
    publishSnapshotId: string,
  ): Promise<PublishSnapshotApiResponse> {
    try {
      return await this.getClient().get<PublishSnapshotApiResponse>(
        `/publish-snapshot/${surveyId}/${publishSnapshotId}`,
      )
    } catch (error) {
      throw ErrorRest.fromRequestError(error as Error)
    }
  }

  async compareWithCurrent(
    surveyId: string,
    publishSnapshotId: string,
  ): Promise<SurveyComparisonApiResponse> {
    try {
      return await this.getClient().get<SurveyComparisonApiResponse>(
        `/publish-snapshot/${surveyId}/compare-with-current/${publishSnapshotId}`,
      )
    } catch (error) {
      throw ErrorRest.fromRequestError(error as Error)
    }
  }

  async mergeResponses(
    surveyId: string,
    targetSnapshotId: string,
    sourceSnapshotId: string,
    options?: MergeOptions,
  ): Promise<MergeResult> {
    try {
      return await this.getClient().post<MergeResult>(
        `/publish-snapshot/${surveyId}/${targetSnapshotId}/merge-from/${sourceSnapshotId}`,
        { options },
      )
    } catch (error) {
      throw ErrorRest.fromRequestError(error as Error)
    }
  }
}

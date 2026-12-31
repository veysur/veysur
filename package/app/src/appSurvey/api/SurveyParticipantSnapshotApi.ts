import {
  PublishSnapshot,
  PublishSnapshotData,
  SettingSurvey,
  SettingProjectGated,
} from 'veysur-common'
import { PropsOf } from '@datacapy/schema'

import { Api, ErrorRest } from 'model'

// 'snapshot' here refers to survey snapshot
export interface SurveyParticipantSnapshotResponse {
  snapshot: PropsOf<PublishSnapshot>
  snapshotData: PropsOf<PublishSnapshotData>
  settingSurveyData: PropsOf<SettingSurvey>
  settingProjectData: SettingProjectGated
}

export class SurveyParticipantSnapshotApi extends Api {
  async getPublishSnapshot(
    surveyId: string,
    authToken: string,
    lang?: string,
  ): Promise<SurveyParticipantSnapshotResponse> {
    try {
      return await this.getClient().get<SurveyParticipantSnapshotResponse>(
        `/survey-participant-snapshot/${surveyId}`,
        {
          headers: {
            Authorization: `Bearer ${authToken}`,
          },
          params: lang ? { lang } : undefined,
        },
      )
    } catch (error) {
      throw ErrorRest.fromRequestError(error as Error)
    }
  }
}

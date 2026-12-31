import { SurveyWriteRequest } from 'veysur-common'
import { Repo, RepoIndexBuilder as repib } from '@datacapy/server'

export class RepoSurveyWriteRequest extends Repo<SurveyWriteRequest> {
  constructor() {
    super({
      name: 'surveyWriteRequest',
      dataSource: 'project',
      autoIndex: false,
      relations: {},
      indexes: {
        idempotency: repib.asc('surveyId').asc('idempotencyKey').unique(),
        surveyCreated: repib
          .asc('surveyId')
          .desc('createdAt')
          .timestamp('createdAt'),
      },
    })
  }
}

export default RepoSurveyWriteRequest

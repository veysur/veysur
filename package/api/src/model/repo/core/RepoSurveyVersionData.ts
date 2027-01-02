import { SurveyVersionData } from 'veysur-common'
import { Repo, RepoIndexBuilder as repib } from '@datacapy/server'

export class RepoSurveyVersionData extends Repo<SurveyVersionData> {
  constructor() {
    super({
      name: 'surveyVersionData',
      dataSource: 'project',
      autoIndex: false,
      relations: {},
      indexes: {
        surveyStateHash: repib.asc('surveyId').asc('stateHash').unique(),
        surveyId: repib.asc('surveyId'),
      },
    })
  }
}

export default RepoSurveyVersionData

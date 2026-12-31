import { SurveyVersion } from 'veysur-common'
import {
  Repo,
  RepoIndexBuilder as repib,
  RepoRelationBuilder as relb,
} from '@datacapy/server'

export class RepoSurveyVersion extends Repo<SurveyVersion> {
  constructor() {
    super({
      name: 'surveyVersion',
      dataSource: 'project',
      autoIndex: false,
      relations: {
        createdBy: relb.belongsToOne('user').key('createdById').fields({
          _id: 1,
          nameFirst: 1,
          nameLast: 1,
        }),
      },
      indexes: {
        createdAt: repib.desc('createdAt').timestamp(),
        surveyCreated: repib
          .asc('surveyId')
          .desc('createdAt')
          .timestamp('createdAt'),
        surveySession: repib
          .asc('surveyId')
          .asc('sessionKey')
          .desc('updatedAt')
          .timestamp('updatedAt'),
        surveyHash: repib
          .asc('surveyId')
          .asc('contentHash')
          .desc('createdAt')
          .timestamp('createdAt'),
        closedAt: repib.desc('closedAt').timestamp(),
      },
    })
  }
}

export default RepoSurveyVersion

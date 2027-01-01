import { SurveyPublication } from 'veysur-common'
import {
  Repo,
  RepoRelationBuilder as relb,
  RepoIndexBuilder as repib,
} from '@datacapy/server'

export class RepoSurveyPublication extends Repo<SurveyPublication> {
  constructor() {
    super({
      name: 'surveyPublication',
      dataSource: 'project', // Logical role bound by deployment
      autoIndex: false,
      relations: {
        snapshot: relb
          .belongsToOne('publishSnapshotData')
          .key('publishSnapshotId'),
        responseCount: relb
          .hasManyCount('surveyResponse')
          .pkey('_id')
          .key('publicationId'),
        publishedBy: relb.belongsToOne('user').key('publishedById'),
      },
      indexes: {
        createdAt: repib.desc('createdAt').timestamp(),
        surveyPublished: repib
          .asc('surveyId')
          .asc('publishedAt')
          .timestamp('publishedAt'),
        publishSnapshotId: repib
          .asc('publishSnapshotId')
          .desc('createdAt')
          .timestamp('createdAt'),
        stoppedAt: repib
          .asc('surveyId')
          .desc('stoppedAt')
          .timestamp('stoppedAt'),
      },
    })
  }

  async getActivePublication({ surveyId }) {
    return await this.findOne({
      surveyId,
      stoppedAt: null,
    })
  }

  async getPublicationsBySnapshot({ publishSnapshotId }) {
    return await this.find({ publishSnapshotId }, { sort: { createdAt: -1 } })
  }
}

export default RepoSurveyPublication

import { PublishSnapshot } from 'veysur-common'
import {
  Repo,
  RepoRelationBuilder as relb,
  RepoIndexBuilder as repib,
} from '@datacapy/server'

export class RepoPublishSnapshot extends Repo<PublishSnapshot> {
  constructor() {
    super({
      name: 'publishSnapshot',
      dataSource: 'project', // Logical role bound by deployment
      autoIndex: false,
      relations: {
        publications: relb
          .hasMany('surveyPublication')
          .key('publishSnapshotId'),
        responseCount: relb
          .hasManyCount('surveyResponse')
          .pkey('_id')
          .key('publishSnapshotId'),
        createdBy: relb.belongsToOne('user').key('createdById').fields({
          _id: 1,
          nameFirst: 1,
          nameLast: 1,
        }),
      },
      indexes: {
        createdAt: repib.desc('createdAt').timestamp(),
        updatedAt: repib.desc('updatedAt').timestamp(),
        createdById: repib
          .asc('createdById')
          .desc('createdAt')
          .timestamp('createdAt'),
        surveyId: repib
          .asc('surveyId')
          .desc('createdAt')
          .timestamp('createdAt'),
        contentHash: repib
          .asc('surveyId')
          .asc('contentHash')
          .desc('createdAt')
          .timestamp('createdAt'),
      },
    })
  }
}

export default RepoPublishSnapshot

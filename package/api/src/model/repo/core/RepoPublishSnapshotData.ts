import { PublishSnapshotData } from 'veysur-common'
import { Repo, RepoIndexBuilder as repib } from '@datacapy/server'

export class RepoPublishSnapshotData extends Repo<PublishSnapshotData> {
  constructor() {
    super({
      name: 'publishSnapshotData',
      dataSource: 'project', // Logical role bound by deployment
      autoIndex: false,
      relations: {},
      indexes: {
        publishSnapshotId: repib.asc('publishSnapshotId'),
        surveyId: repib.asc('survey._id'),
      },
    })
  }
}

export default RepoPublishSnapshotData

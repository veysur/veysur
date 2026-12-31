import { Repo, RepoIndexBuilder as repib } from '@datacapy/server'
import { PublishSnapshotParticipantAttribute } from 'veysur-common'

export class RepoPublishSnapshotParticipantAttribute extends Repo<PublishSnapshotParticipantAttribute> {
  constructor() {
    super({
      name: 'publishSnapshotParticipantAttribute',
      dataSource: 'project',
      autoIndex: false,
      indexes: {
        publishSnapshotId: repib.asc('publishSnapshotId').unique(),
      },
    })
  }
}

export default RepoPublishSnapshotParticipantAttribute

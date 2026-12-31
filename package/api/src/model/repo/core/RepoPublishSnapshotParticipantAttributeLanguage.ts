import { Repo, RepoIndexBuilder as repib } from '@datacapy/server'
import { PublishSnapshotParticipantAttributeLanguage } from 'veysur-common'

export class RepoPublishSnapshotParticipantAttributeLanguage extends Repo<PublishSnapshotParticipantAttributeLanguage> {
  constructor() {
    super({
      name: 'publishSnapshotParticipantAttributeLanguage',
      dataSource: 'project',
      autoIndex: false,
      indexes: {
        snapshotLanguage: repib
          .asc('publishSnapshotId')
          .asc('languageCode')
          .unique(),
      },
    })
  }
}

export default RepoPublishSnapshotParticipantAttributeLanguage

import { Repo, RepoIndexBuilder as repib } from '@datacapy/server'
import { PublishSnapshotLanguage } from 'veysur-common'

export class RepoPublishSnapshotLanguage extends Repo<PublishSnapshotLanguage> {
  constructor() {
    super({
      name: 'publishSnapshotLanguage',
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

export default RepoPublishSnapshotLanguage

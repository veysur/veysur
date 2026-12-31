import { genUniqueId } from '@datacapy/id'

import { Survey } from './Survey'

export class PublishSnapshotData {
  survey: Survey

  constructor(data) {
    this._id = data?._id || genUniqueId()
    this.publishSnapshotId = data?.publishSnapshotId
    this.survey = data?.survey && new Survey(data.survey)
  }
}

export interface PublishSnapshotData {
  _id: string
  publishSnapshotId: string
}

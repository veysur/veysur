import { Registry } from 'common'
import { getRestClient } from 'registry'

import { PublishSnapshotApi } from '../model'

const KEY_REGISTRY_API_SURVEY_SNAPSHOT = 'api:publish-snapshot'

export function createPublishSnapshotApi() {
  return new PublishSnapshotApi(getRestClient())
}

export const getPublishSnapshotApi = (): PublishSnapshotApi => {
  return Registry.getInstance().get(
    KEY_REGISTRY_API_SURVEY_SNAPSHOT,
    createPublishSnapshotApi,
  )
}

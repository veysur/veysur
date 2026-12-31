import { Registry } from 'common'
import { getRestClient } from 'registry'

import { SurveyVersionApi } from '../model'

const KEY_REGISTRY_API_SURVEY_VERSION = 'api:survey-version'

export function createSurveyVersionApi() {
  return new SurveyVersionApi(getRestClient())
}

export const getSurveyVersionApi = (): SurveyVersionApi => {
  return Registry.getInstance().get(
    KEY_REGISTRY_API_SURVEY_VERSION,
    createSurveyVersionApi,
  )
}

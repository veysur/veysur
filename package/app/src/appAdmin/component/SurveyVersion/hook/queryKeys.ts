import type { QueryKey } from '@tanstack/react-query'

import {
  KEY_STATE_SURVEY_VERSION_LIST,
  KEY_STATE_SURVEY_VERSION,
} from 'appAdmin/common'

export function surveyVersionListKey(surveyId?: string): QueryKey[] {
  return [[KEY_STATE_SURVEY_VERSION_LIST, surveyId]]
}

export function surveyVersionKey(
  surveyId?: string,
  versionId?: string,
): QueryKey[] {
  return [[KEY_STATE_SURVEY_VERSION, surveyId, versionId]]
}

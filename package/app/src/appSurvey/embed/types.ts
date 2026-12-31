import type { PropsOf } from '@datacapy/schema'
import type { SettingProjectGated, SettingSurvey, Survey } from 'veysur-common'

// Shapes written by the API's ServiceSurveyEmbedArtefact
export interface SurveyEmbedPointer {
  version: number
  surveyId: string
  publishSnapshotId: string
  publicationId: string
  languages: string[]
  defaultLanguage: string | null
  access: {
    embed?: boolean
    embedDomains?: string[] | null
    open?: boolean
    publicReg?: boolean
  }
  schedule?: { start: string | null; end: string | null }
  noBrandAvailable: boolean
  settingSurveyData: PropsOf<SettingSurvey>
  settingProjectData: SettingProjectGated
}

export interface SurveyEmbedArtefact {
  snapshotData: { survey: PropsOf<Survey> }
}

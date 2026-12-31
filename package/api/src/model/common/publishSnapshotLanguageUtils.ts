import { DataSourceContext } from '@datacapy/om'
import { mergeSurveyLanguageIntoSurvey, Survey } from 'veysur-common'
import type { RepoPublishSnapshotLanguage } from 'model'

export async function mergePublishSnapshotLanguages(
  repo: RepoPublishSnapshotLanguage,
  survey: Survey,
  publishSnapshotId: string,
  langCodes: string[],
  context: DataSourceContext,
): Promise<Survey> {
  if (!langCodes.length) return survey
  const snapshots = await repo.find(
    { publishSnapshotId, languageCode: { $in: langCodes } },
    { context },
  )
  return snapshots.length
    ? mergeSurveyLanguageIntoSurvey(survey, snapshots)
    : survey
}

---
'veysur-common': minor
'veysur-api': minor
'veysur-app': minor
---

Rename the publication snapshot models and API for clarity: `SurveySnapshotPartial` becomes `PublishSnapshot`, `SurveySnapshot` becomes `PublishSnapshotData`, the language and participant-attribute snapshot models gain `PublishSnapshot` names, and `snapshotId` fields become `publishSnapshotId`. The publication snapshot service moves from `/survey-snapshot` to `/publish-snapshot` and the participant attribute snapshot service moves from `/survey-participant-attribute-snapshot` to `/publish-snapshot-participant-attribute`. A data migration renames the tables and columns and rebuilds their indexes; IDs are unchanged.

`.vssp` archives now write `publishSnapshot.json`, `publishSnapshotData.json`, `publishSnapshotLanguages.json` and the matching participant attribute files with `publishSnapshotId` fields. The importer still reads older archives with the legacy `surveySnapshot*` filenames and `snapshotId` fields; that legacy read path will be removed in a future release.

// Compile-time guard, checked by `pnpm typecheck` and never run: a migrated
// model must not contain an `any` field. A bare `sb.object()` / `sb.array()`
// infers `any`, so a schema can compile while a field silently loses its type.
// Add each model migrated to inferred types to `Migrated`.
import type { DataTransferJob } from './DataTransferJob'
import type { EmailSuppression } from '../../server/constructor/EmailSuppression'
import type { EmailTemplate } from './EmailTemplate'
import type { File } from './File'
import type { Notification } from './Notification'
import type { Project } from './Project'
import type { ProjectAdmin } from './ProjectAdmin'
import type { SurveyBase } from './Survey/SurveyBase'
import type { SurveyElementBase } from './Survey/SurveyElementBase'
import type { SurveyAnswerOption } from './Survey/SurveyAnswerOption'
import type { SurveySection } from './Survey/SurveySection'
import type { SurveySubquestion } from './Survey/SurveySubquestion'
import type { PublishSnapshot } from './PublishSnapshot'
import type { SurveyLanguage } from './SurveyLanguage'
import type { PublishSnapshotLanguage } from './PublishSnapshotLanguage'
import type { SurveyParticipant } from './SurveyParticipant'
import type { SurveyParticipantAttribute } from './SurveyParticipantAttribute'
import type { SurveyParticipantAttributeLanguage } from './SurveyParticipantAttributeLanguage'
import type { PublishSnapshotParticipantAttributeLanguage } from './PublishSnapshotParticipantAttributeLanguage'
import type { PublishSnapshotParticipantAttribute } from './PublishSnapshotParticipantAttribute'
import type { SurveyPublication } from './SurveyPublication'
import type { SurveyVersion } from './SurveyVersion'
import type { SurveyVersionData } from './SurveyVersionData'
import type { SurveyWriteRequest } from './SurveyWriteRequest'
import type { Task } from '../../server/constructor/Task'
import type { TaskExecution } from '../../server/constructor/TaskExecution'
import type { User } from './User'
import type { UserAccessToken } from './UserAccessToken'

type IsAny<T> = 0 extends 1 & T ? true : false

/** Names of the fields of `T` whose type is `any`. */
export type AnyKeys<T> = {
  [K in keyof T]-?: IsAny<T[K]> extends true ? K : never
}[keyof T]

type Migrated = {
  DataTransferJob: DataTransferJob
  EmailSuppression: EmailSuppression
  EmailTemplate: EmailTemplate
  File: File
  Notification: Notification
  Project: Project
  ProjectAdmin: ProjectAdmin
  SurveyAnswerOption: SurveyAnswerOption
  SurveyBase: SurveyBase
  SurveyElementBase: SurveyElementBase
  SurveyLanguage: SurveyLanguage
  PublishSnapshotLanguage: PublishSnapshotLanguage
  SurveyParticipant: SurveyParticipant
  SurveyParticipantAttribute: SurveyParticipantAttribute
  SurveyParticipantAttributeLanguage: SurveyParticipantAttributeLanguage
  PublishSnapshotParticipantAttributeLanguage: PublishSnapshotParticipantAttributeLanguage
  PublishSnapshotParticipantAttribute: PublishSnapshotParticipantAttribute
  SurveyPublication: SurveyPublication
  SurveyVersion: SurveyVersion
  SurveyVersionData: SurveyVersionData
  SurveyWriteRequest: SurveyWriteRequest
  SurveySection: SurveySection
  SurveySubquestion: SurveySubquestion
  PublishSnapshot: PublishSnapshot
  Task: Task
  TaskExecution: TaskExecution
  User: User
  UserAccessToken: UserAccessToken
}

type MustBeNever<T extends never> = T

/** Fails to compile, naming the model and field, when a migrated model has an `any` field. */
export type NoAnyFields = MustBeNever<
  { [M in keyof Migrated]: AnyKeys<Migrated[M]> }[keyof Migrated]
>

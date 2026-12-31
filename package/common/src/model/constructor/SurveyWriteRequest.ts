import { SchemaConstructor } from '@datacapy/schema'
import type { tagsSchema as t } from '@datacapy/schema'

import type { Patch } from '../service/Patcher'
import type { SurveyVersionProvenance } from './SurveyVersion'
import { SchemaSurveyWriteRequest } from './SurveyWriteRequest.schema'

type InternalId = string & t.MaxLength<17>

export type SurveyWriteCapability =
  'draftContent' | 'publish' | 'bulk' | 'import' | 'delete' | 'outbound'

export type SurveyWriteOperation =
  | { type: 'survey.patch'; patches: Patch[] }
  | { type: 'survey.publish'; options?: Record<string, unknown> }
  | { type: 'survey.delete' }
  | { type: 'survey.restore'; versionId: string }

export type SurveyWriteRequestStatus =
  'proposed' | 'applied' | 'failed' | 'rejected'

/** @schema surveyWriteRequest construct=SurveyWriteRequest strict */
export interface SurveyWriteRequestFields {
  _id: InternalId & t.Required & t.InitFn<'genUniqueId'>
  surveyId: InternalId & t.Required
  requestedById: InternalId & t.Required
  idempotencyKey: string & t.Required & t.MaxLength<128>
  baseVersionId: (InternalId & t.Default<null>) | null
  resultVersionId: (InternalId & t.Default<null>) | null
  status: SurveyWriteRequestStatus & t.Required & t.Default<'proposed'>
  operations: SurveyWriteOperation[] & t.Default<t.EmptyArray> & t.Opaque
  capabilities: SurveyWriteCapability[] & t.Default<t.EmptyArray> & t.Opaque
  requiresConfirmation: boolean & t.Default<false>
  confirmedAt: (Date & t.Default<null>) | null
  preview: (Record<string, unknown> & t.NonStrict & t.Opaque) | null
  provenance:
    (SurveyVersionProvenance & t.NonStrict & t.Opaque & t.Default<null>) | null
  error: (string & t.Default<null> & t.MaxLength<2000>) | null
  createdAt: Date & t.Default<'now'>
  updatedAt: Date & t.Default<'now'>
  appliedAt: (Date & t.Default<null>) | null
}

/** Fields come from the generated {@link SchemaSurveyWriteRequest}. */
export class SurveyWriteRequest extends SchemaConstructor.from(
  SchemaSurveyWriteRequest,
) {}

export default SurveyWriteRequest

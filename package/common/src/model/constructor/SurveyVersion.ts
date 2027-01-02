import { SchemaConstructor } from '@datacapy/schema'
import type { tagsSchema as t } from '@datacapy/schema'

import { SchemaSurveyVersion } from './SurveyVersion.schema'

type InternalId = string & t.MaxLength<17>
type Hash = string & t.MinLength<64> & t.MaxLength<64>

export type SurveyVersionKind =
  'editSession' | 'agentTurn' | 'publish' | 'import' | 'restore' | 'manual'

export interface SurveyVersionProvenance {
  source: 'agent' | 'automation'
  provider?: string | null
  model?: string | null
  correlationId?: string | null
}

/** @schema surveyVersion construct=SurveyVersion strict */
export interface SurveyVersionFields {
  _id: InternalId & t.Required & t.InitFn<'genUniqueId'>
  surveyId: InternalId & t.Required
  createdById: InternalId & t.Required
  kind: SurveyVersionKind & t.Required & t.Default<'manual'>
  pinned: boolean & t.Default<false>
  label: (string & t.Default<null> & t.MaxLength<255>) | null
  notes: (string & t.Default<null> & t.MaxLength<4000>) | null
  contentHash: Hash & t.Required
  stateHash: Hash & t.Required
  sourceVersionId: (InternalId & t.Default<null>) | null
  publishSnapshotId: (InternalId & t.Default<null>) | null
  sessionKey: (string & t.Default<null> & t.MaxLength<128>) | null
  provenance:
    (SurveyVersionProvenance & t.NonStrict & t.Opaque & t.Default<null>) | null
  createdAt: Date & t.Default<'now'>
  updatedAt: Date & t.Default<'now'>
  closedAt: (Date & t.Default<null>) | null
  /** Populated relation: the user who created the version */
  createdBy?: {
    _id: string
    nameFirst?: string | null
    nameLast?: string | null
  } & t.Relation
}

/** Fields come from the generated {@link SchemaSurveyVersion}. */
export class SurveyVersion extends SchemaConstructor.from(
  SchemaSurveyVersion,
) {}

export default SurveyVersion

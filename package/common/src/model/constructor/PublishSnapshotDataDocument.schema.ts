// Generated from PublishSnapshotDataDocument.ts by datacapy-gen. Do not edit.
// cspell:disable
import { Schema, SchemaBuilder as sb } from '@datacapy/schema'
import type { AssertSchema, SpecFor } from '@datacapy/schema'
import type { PublishSnapshotDataDocument } from './PublishSnapshotDataDocument'
import { SchemaSurvey } from './SurveyDocument.schema'
import type { SurveyDocument } from './SurveyDocument'

export class SchemaPublishSnapshotData extends Schema.from(
  sb
    .schema('publishSnapshotData')
    .construct('PublishSnapshotData')
    .strict()
    .shape({
      _id: sb.string().required().maxLength(17),
      publishSnapshotId: sb.string().required().maxLength(17),
      survey: sb.refTo<SpecFor<SurveyDocument>>(
        (): unknown => new SchemaSurvey(),
      ),
    }),
) {}

const _checkSchemaPublishSnapshotData: AssertSchema<
  SchemaPublishSnapshotData,
  PublishSnapshotDataDocument
> = true
void _checkSchemaPublishSnapshotData

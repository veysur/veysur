jest.useRealTimers()

import {
  expectValidAndStrict,
  schemaBehaviour,
} from '../../test-utils/schemaEquivalence'
import { SchemaPublishSnapshotParticipantAttributeLanguage } from './PublishSnapshotParticipantAttributeLanguage.schema'

it('SchemaPublishSnapshotParticipantAttributeLanguage validates as recorded and rejects unknown keys', async () => {
  const behaviour = await schemaBehaviour(
    new SchemaPublishSnapshotParticipantAttributeLanguage(),
    {
      _id: 'i1',
      publishSnapshotId: 'n1',
      surveyId: 's1',
      languageCode: 'en',
      data: {},
      contentHash: 'a'.repeat(64),
    },
  )
  expectValidAndStrict(behaviour)
  expect(behaviour).toMatchSnapshot()
})

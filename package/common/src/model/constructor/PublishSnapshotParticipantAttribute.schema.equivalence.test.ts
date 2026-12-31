jest.useRealTimers()

import {
  expectValidAndStrict,
  schemaBehaviour,
} from '../../test-utils/schemaEquivalence'
import { SchemaPublishSnapshotParticipantAttribute } from './PublishSnapshotParticipantAttribute.schema'

it('SchemaPublishSnapshotParticipantAttribute validates as recorded and rejects unknown keys', async () => {
  const behaviour = await schemaBehaviour(
    new SchemaPublishSnapshotParticipantAttribute(),
    {
      _id: 'i1',
      publishSnapshotId: 'n1',
      surveyId: 's1',
      attributes: [],
      contentHash: 'a'.repeat(64),
    },
  )
  expectValidAndStrict(behaviour)
  expect(behaviour).toMatchSnapshot()
})

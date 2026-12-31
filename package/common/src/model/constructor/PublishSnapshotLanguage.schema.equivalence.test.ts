jest.useRealTimers()

import {
  expectValidAndStrict,
  schemaBehaviour,
} from '../../test-utils/schemaEquivalence'
import { SchemaPublishSnapshotLanguage } from './PublishSnapshotLanguage.schema'

it('SchemaPublishSnapshotLanguage validates as recorded and rejects unknown keys', async () => {
  const behaviour = await schemaBehaviour(new SchemaPublishSnapshotLanguage(), {
    _id: 'i1',
    publishSnapshotId: 'n1',
    surveyId: 's1',
    languageCode: 'en',
    contentHash: 'a'.repeat(64),
    data: { title: 'T' },
  })
  expectValidAndStrict(behaviour)
  expect(behaviour).toMatchSnapshot()
})

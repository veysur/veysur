jest.mock('@datacapy/id', () => ({
  ...jest.requireActual('@datacapy/id'),
  genUniqueId: jest.fn(),
}))

import { constructorBehaviour } from '../../test-utils/constructorEquivalence'
import { SchemaPublishSnapshotLanguage } from './PublishSnapshotLanguage.schema'
import { PublishSnapshotLanguage } from './PublishSnapshotLanguage'

it('PublishSnapshotLanguage behaves as recorded', () => {
  expect(
    constructorBehaviour(
      PublishSnapshotLanguage,
      new SchemaPublishSnapshotLanguage().builderFields(),
    ),
  ).toMatchSnapshot()
})

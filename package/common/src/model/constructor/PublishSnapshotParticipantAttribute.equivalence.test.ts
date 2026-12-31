jest.mock('@datacapy/id', () => ({
  ...jest.requireActual('@datacapy/id'),
  genUniqueId: jest.fn(),
}))

import { constructorBehaviour } from '../../test-utils/constructorEquivalence'
import { SchemaPublishSnapshotParticipantAttribute } from './PublishSnapshotParticipantAttribute.schema'
import { PublishSnapshotParticipantAttribute } from './PublishSnapshotParticipantAttribute'

it('PublishSnapshotParticipantAttribute behaves as recorded', () => {
  expect(
    constructorBehaviour(
      PublishSnapshotParticipantAttribute,
      new SchemaPublishSnapshotParticipantAttribute().builderFields(),
    ),
  ).toMatchSnapshot()
})

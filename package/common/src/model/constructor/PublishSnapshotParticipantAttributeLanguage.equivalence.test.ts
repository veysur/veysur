jest.mock('@datacapy/id', () => ({
  ...jest.requireActual('@datacapy/id'),
  genUniqueId: jest.fn(),
}))

import { constructorBehaviour } from '../../test-utils/constructorEquivalence'
import { SchemaPublishSnapshotParticipantAttributeLanguage } from './PublishSnapshotParticipantAttributeLanguage.schema'
import { PublishSnapshotParticipantAttributeLanguage } from './PublishSnapshotParticipantAttributeLanguage'

it('PublishSnapshotParticipantAttributeLanguage behaves as recorded', () => {
  expect(
    constructorBehaviour(
      PublishSnapshotParticipantAttributeLanguage,
      new SchemaPublishSnapshotParticipantAttributeLanguage().builderFields(),
    ),
  ).toMatchSnapshot()
})

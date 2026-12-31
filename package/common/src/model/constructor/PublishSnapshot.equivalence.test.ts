jest.mock('@datacapy/id', () => ({
  ...jest.requireActual('@datacapy/id'),
  genUniqueId: jest.fn(),
}))

import { constructorBehaviour } from '../../test-utils/constructorEquivalence'
import { publishSnapshotSpec } from '../schema/SchemaPublishSnapshot'
import { PublishSnapshot } from './PublishSnapshot'

it('PublishSnapshot behaves as recorded', () => {
  expect(
    constructorBehaviour(PublishSnapshot, publishSnapshotSpec),
  ).toMatchSnapshot()
})

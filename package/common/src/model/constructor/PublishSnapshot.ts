import { SchemaConstructor } from '@datacapy/schema'

import { SchemaPublishSnapshot } from '../schema/SchemaPublishSnapshot'

/** Fields come from {@link SchemaPublishSnapshot}. */
export class PublishSnapshot extends SchemaConstructor.from(
  SchemaPublishSnapshot,
) {}

import { DatabasePatchInterface } from '@datacapy/migrate'
import { ModelManager, DataSourceContext } from '@datacapy/om'

import { CORE_PROJECT_REPOS } from '../../coreProjectRepos'

/**
 * Cloud project creation and older project databases can be missing tables or
 * indexes for a core project repo after lazy table creation. Make sure every
 * project database has all of them before the API relies on the schema.
 */
export default class InitProjectSchema implements DatabasePatchInterface {
  version = '2027-01-01_1100'
  description = 'Create any missing core project tables and indexes'
  dataSourceName = 'project'

  async update(
    modelManager: ModelManager,
    context: DataSourceContext,
  ): Promise<void> {
    for (const name of CORE_PROJECT_REPOS) {
      const repo = modelManager.getRepo(name)
      if (repo?.hasIndexes()) await repo.createIndexes(context)
    }
  }
}

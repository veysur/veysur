import { DatabasePatchInterface } from '@datacapy/migrate'
import { ModelManager, DataSourceContext } from '@datacapy/om'

import { isSelfHosted } from 'config/edition'
import { CORE_PROJECT_REPOS } from '../../coreProjectRepos'

/**
 * Self-hosted runs one database and only invokes the `account` migration pass,
 * so create the core project tables and indexes before the project migration
 * pass replays the project patches against that database. Cloud creates them
 * when a project is created.
 */
export default class InitSelfHostedProjectRepos implements DatabasePatchInterface {
  version = '2027-01-01_1000'
  description = 'Create core project tables and indexes on self-hosted'
  dataSourceName = 'account'

  async update(
    modelManager: ModelManager,
    context: DataSourceContext,
  ): Promise<void> {
    if (!isSelfHosted()) return

    for (const name of CORE_PROJECT_REPOS) {
      const repo = modelManager.getRepo(name)
      if (repo?.hasIndexes()) await repo.createIndexes(context)
    }
  }
}

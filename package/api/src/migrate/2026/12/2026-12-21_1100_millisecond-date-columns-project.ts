import { DatabasePatchInterface } from '@datacapy/migrate'
import { ModelManager, DataSourceContext } from '@datacapy/om'
import { DataSourceMysql } from '@datacapy/server'

/**
 * Rebuild the generated date columns of each project database to hold milliseconds, so that an
 * index can serve a date sort. Each table is copied and takes no writes while
 * it is. A version that cuts date filters to whole seconds must not be left
 * running against the rebuilt columns. Idempotent.
 */
export default class MillisecondDateColumnsProject implements DatabasePatchInterface {
  version = '2026-12-21_1100'
  description = 'Hold milliseconds in project date columns'
  dataSourceName = 'project'

  async update(
    modelManager: ModelManager,
    context: DataSourceContext,
  ): Promise<void> {
    // Any repo of this datasource reaches it
    const repo = modelManager.getRepo('surveyResponse')
    if (!repo) throw new Error('surveyResponse repository not found')

    const dataSource = (await repo.getDataSource(context)) as DataSourceMysql
    try {
      const count = await dataSource.upgradeDateColumns()
      console.log(`✓ Rebuilt ${count} date columns`)
    } finally {
      repo.releaseDataSource(context)
    }
  }
}

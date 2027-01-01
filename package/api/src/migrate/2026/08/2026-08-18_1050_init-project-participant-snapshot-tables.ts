import { DatabasePatchInterface } from '@datacapy/migrate'
import { ModelManager, DataSourceContext } from '@datacapy/om'

export default class InitProjectParticipantSnapshotTables implements DatabasePatchInterface {
  version = '2026-08-18_1050'
  description = 'Create the participant snapshot tables and their indexes'
  dataSourceName = 'project'

  async update(
    modelManager: ModelManager,
    context: DataSourceContext,
  ): Promise<void> {
    console.log('\nCreating participant snapshot tables...')

    for (const repoName of [
      'publishSnapshotParticipantAttribute',
      'publishSnapshotParticipantAttributeLanguage',
    ]) {
      console.log(`  Creating ${repoName} table and indexes...`)
      const repo = modelManager.getRepo(repoName)
      if (repo) await repo.createIndexes(context)
      console.log(`  ✓ ${repoName} ready`)
    }

    console.log('✓ Participant snapshot tables ready\n')
  }
}

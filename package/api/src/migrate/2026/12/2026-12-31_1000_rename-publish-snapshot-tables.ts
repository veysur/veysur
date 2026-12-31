// cspell:ignore jdoc
import { DatabasePatchInterface } from '@datacapy/migrate'
import { ModelManager, DataSourceContext } from '@datacapy/om'

/**
 * Rename the publication snapshot family for clarity:
 *   surveySnapshotPartial -> publishSnapshot
 *   surveySnapshot -> publishSnapshotData
 *   surveyLanguageSnapshot -> publishSnapshotLanguage
 *   surveyParticipantAttributeSnapshot -> publishSnapshotParticipantAttribute
 *   surveyParticipantAttributeLanguageSnapshot -> publishSnapshotParticipantAttributeLanguage
 *
 * The `snapshotId` field is renamed `publishSnapshotId` in those tables, in
 * `surveyPublication` and in `surveyResponse`. IDs are unchanged, so
 * publications and responses keep pointing at their snapshot. Generated
 * columns and indexes are rebuilt from the current repo declarations.
 */

type Exec = (sql: string, values?: unknown[]) => Promise<unknown>

const TABLE_RENAMES: Array<[string, string]> = [
  ['surveySnapshotPartial', 'publishSnapshot'],
  ['surveySnapshot', 'publishSnapshotData'],
  ['surveyLanguageSnapshot', 'publishSnapshotLanguage'],
  ['surveyParticipantAttributeSnapshot', 'publishSnapshotParticipantAttribute'],
  [
    'surveyParticipantAttributeLanguageSnapshot',
    'publishSnapshotParticipantAttributeLanguage',
  ],
]

const FIELD_RENAME_TABLES = ['surveyPublication', 'surveyResponse']
const NEW_VERSION_REPOS = [
  'surveyVersion',
  'surveyVersionData',
  'surveyWriteRequest',
]

const JDOC = 'jdoc'
const PK = 'gen__id'

interface GeneratedColumnRow {
  columnName: string
  expression: string
}

export default class RenamePublishSnapshotTables implements DatabasePatchInterface {
  version = '2026-12-31_1000'
  description =
    'Rename publication snapshot tables and snapshotId fields to publishSnapshot*'
  dataSourceName = 'project'

  async update(
    modelManager: ModelManager,
    context: DataSourceContext,
  ): Promise<void> {
    const anchorRepo = modelManager.getRepo('survey')
    if (!anchorRepo) throw new Error('survey repository not found')

    const ds = (await anchorRepo.getDataSource(context)) as unknown as {
      execute: Exec
    }
    const exec: Exec = (sql, values) => ds.execute(sql, values)

    const tablesToRebuild = new Set<string>()
    let released = false

    try {
      for (const [oldName, newName] of TABLE_RENAMES) {
        const hasOld = await this.tableExists(exec, oldName)
        const hasNew = await this.tableExists(exec, newName)
        if (hasOld) {
          if (hasNew) {
            const count = await this.rowCount(exec, newName)
            if (count > 0) {
              throw new Error(
                `Both \`${oldName}\` and non-empty \`${newName}\` exist — resolve manually`,
              )
            }
            await exec(`DROP TABLE \`${newName}\``)
          }
          await exec(`RENAME TABLE \`${oldName}\` TO \`${newName}\``)
          console.log(`  renamed ${oldName} -> ${newName}`)
          tablesToRebuild.add(newName)
        } else if (hasNew) {
          tablesToRebuild.add(newName)
        }
      }

      for (const table of FIELD_RENAME_TABLES) {
        if (await this.tableExists(exec, table)) {
          tablesToRebuild.add(table)
        }
      }

      let migratedRows = 0
      for (const table of tablesToRebuild) {
        if (!(await this.tableExists(exec, table))) continue
        migratedRows += await this.renameSnapshotIdField(exec, table)
      }

      const tablesNeedingIndexRebuild: string[] = []
      for (const table of tablesToRebuild) {
        if (!(await this.tableExists(exec, table))) continue
        const columns = await this.generatedColumns(exec, table)
        const hasLegacySnapshotColumn = columns.some((column) =>
          /\$\.snapshotId\b/.test(column.expression),
        )
        if (
          TABLE_RENAMES.some(([, newName]) => newName === table) ||
          hasLegacySnapshotColumn
        ) {
          await this.dropSecondaryGeneratedColumns(exec, table, columns)
          tablesNeedingIndexRebuild.push(table)
        }
      }

      // Raw SQL above bypassed the repo CRUD methods, which pair
      // acquire/release internally; release the ref getDataSource() took.
      anchorRepo.releaseDataSource(context)
      released = true

      for (const table of tablesNeedingIndexRebuild) {
        const repo = modelManager.getRepo(table)
        if (repo) await repo.createIndexes(context)
      }
      for (const repoName of NEW_VERSION_REPOS) {
        const repo = modelManager.getRepo(repoName)
        if (repo) await repo.createIndexes(context)
      }
      console.log(
        `✓ Renamed publish snapshot tables; migrated ${migratedRows} document(s)`,
      )
    } finally {
      if (!released) anchorRepo.releaseDataSource(context)
    }
  }

  private async tableExists(exec: Exec, name: string): Promise<boolean> {
    const [rows] = (await exec(
      `SELECT COUNT(*) AS count FROM information_schema.tables
       WHERE table_schema = DATABASE() AND table_name = ?`,
      [name],
    )) as [Array<{ count: number }>]
    return rows[0].count > 0
  }

  private async rowCount(exec: Exec, table: string): Promise<number> {
    const [rows] = (await exec(
      `SELECT COUNT(*) AS count FROM \`${table}\``,
    )) as [Array<{ count: number }>]
    return rows[0].count
  }

  private async renameSnapshotIdField(
    exec: Exec,
    table: string,
  ): Promise<number> {
    const [moved] = (await exec(
      `UPDATE \`${table}\`
       SET \`${JDOC}\` = JSON_SET(
         JSON_REMOVE(\`${JDOC}\`, '$.snapshotId'),
         '$.publishSnapshotId',
         JSON_VALUE(\`${JDOC}\`, '$.snapshotId')
       )
       WHERE JSON_CONTAINS_PATH(\`${JDOC}\`, 'one', '$.snapshotId')
         AND NOT JSON_CONTAINS_PATH(\`${JDOC}\`, 'one', '$.publishSnapshotId')`,
    )) as [{ affectedRows: number }]
    const [removed] = (await exec(
      `UPDATE \`${table}\`
       SET \`${JDOC}\` = JSON_REMOVE(\`${JDOC}\`, '$.snapshotId')
       WHERE JSON_CONTAINS_PATH(\`${JDOC}\`, 'one', '$.snapshotId')`,
    )) as [{ affectedRows: number }]
    return moved.affectedRows + removed.affectedRows
  }

  private async generatedColumns(
    exec: Exec,
    table: string,
  ): Promise<GeneratedColumnRow[]> {
    const [rows] = (await exec(
      `SELECT COLUMN_NAME AS columnName, GENERATION_EXPRESSION AS expression
       FROM information_schema.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE()
         AND TABLE_NAME = ?
         AND COLUMN_NAME <> ?
         AND GENERATION_EXPRESSION <> ''`,
      [table, PK],
    )) as [GeneratedColumnRow[]]
    return rows
  }

  private async dropSecondaryGeneratedColumns(
    exec: Exec,
    table: string,
    columns: GeneratedColumnRow[],
  ): Promise<void> {
    for (const { columnName } of columns) {
      await exec(`ALTER TABLE \`${table}\` DROP COLUMN \`${columnName}\``)
    }
  }
}

// cspell:ignore jdoc
import { DatabasePatchInterface } from '@datacapy/migrate'
import { ModelManager, DataSourceContext } from '@datacapy/om'
import { generateSurveyStateHash } from 'veysur-common/util/generateSurveyHash'

/**
 * Deduplicate survey version payloads by state hash.
 *
 * Existing `surveyVersionData` rows were keyed by `versionId`; they now store
 * the state hash shared by versions with identical draft state. This patch
 * backfills `stateHash` on both tables, merges duplicate payload rows per
 * survey and rebuilds generated columns and indexes from the current repo
 * declarations.
 */

type Exec = (sql: string, values?: unknown[]) => Promise<unknown>

const JDOC = 'jdoc'
const PK = 'gen__id'
const TABLES = ['surveyVersion', 'surveyVersionData'] as const
const HASH_PATTERN = /^[0-9a-f]{64}$/

interface JdocRow {
  [PK]: string
  jdoc: Record<string, unknown> | string
}

export default class DedupSurveyVersionData implements DatabasePatchInterface {
  version = '2027-01-01_1200'
  description = 'Deduplicate survey version payloads by state hash'
  dataSourceName = 'project'

  async update(
    modelManager: ModelManager,
    context: DataSourceContext,
  ): Promise<void> {
    const anchorRepo = modelManager.getRepo('surveyVersion')
    if (!anchorRepo) throw new Error('surveyVersion repository not found')

    const ds = (await anchorRepo.getDataSource(context)) as unknown as {
      execute: Exec
    }
    const exec: Exec = (sql, values) => ds.execute(sql, values)

    let versionsUpdated = 0
    let payloadsUpdated = 0
    let duplicatesRemoved = 0
    let skipped = 0

    try {
      const hasVersionTable = await this.tableExists(exec, 'surveyVersion')
      const hasDataTable = await this.tableExists(exec, 'surveyVersionData')
      const versionIdToHash = new Map<string, string>()

      if (hasDataTable) {
        const dataRows = await this.readRows(exec, 'surveyVersionData')
        const computed = new Map<
          string,
          { row: JdocRow; surveyId: string; stateHash: string }
        >()

        for (const row of dataRows) {
          const parsed = this.parseRow(row, 'surveyVersionData')
          if (!parsed) {
            skipped++
            continue
          }
          const existingHash =
            typeof parsed.stateHash === 'string' &&
            HASH_PATTERN.test(parsed.stateHash)
              ? parsed.stateHash
              : null
          const hash = existingHash ?? this.computeHash(parsed, row)
          if (!hash) {
            if (!existingHash) skipped++
            continue
          }
          if (typeof parsed.versionId === 'string') {
            versionIdToHash.set(parsed.versionId, hash)
          }
          const surveyId =
            typeof parsed.surveyId === 'string' ? parsed.surveyId : ''
          if (!surveyId) {
            console.log(
              `[surveyVersionDedup] skipped malformed surveyVersionData row ${row[PK]}: missing surveyId`,
            )
            skipped++
            continue
          }
          computed.set(row[PK], { row, surveyId, stateHash: hash })
        }

        const groups = new Map<
          string,
          Array<{ row: JdocRow; surveyId: string; stateHash: string }>
        >()
        for (const entry of computed.values()) {
          const key = `${entry.surveyId}\u0000${entry.stateHash}`
          const group = groups.get(key) ?? []
          group.push(entry)
          groups.set(key, group)
        }

        for (const group of groups.values()) {
          group.sort((a, b) => a.row[PK].localeCompare(b.row[PK]))
          const [keep, ...duplicates] = group
          const parsed = this.parseRow(keep.row, 'surveyVersionData')
          if (!parsed) continue
          if (parsed.stateHash !== keep.stateHash || 'versionId' in parsed) {
            parsed.stateHash = keep.stateHash
            delete parsed.versionId
            await this.writeJdoc(
              exec,
              'surveyVersionData',
              keep.row[PK],
              parsed,
            )
            payloadsUpdated++
          }
          for (const duplicate of duplicates) {
            await exec(
              `DELETE FROM \`surveyVersionData\` WHERE \`${PK}\` = ?`,
              [duplicate.row[PK]],
            )
            duplicatesRemoved++
          }
        }
      }

      if (hasVersionTable) {
        const versionRows = await this.readRows(exec, 'surveyVersion')
        for (const row of versionRows) {
          const parsed = this.parseRow(row, 'surveyVersion')
          if (!parsed) {
            skipped++
            continue
          }
          if (
            typeof parsed.stateHash === 'string' &&
            HASH_PATTERN.test(parsed.stateHash)
          ) {
            continue
          }
          const versionId =
            typeof parsed._id === 'string' ? parsed._id : row[PK]
          const hash = versionIdToHash.get(versionId)
          if (!hash) {
            console.log(
              `[surveyVersionDedup] skipped surveyVersion ${versionId}: no usable data row`,
            )
            skipped++
            continue
          }
          parsed.stateHash = hash
          await this.writeJdoc(exec, 'surveyVersion', row[PK], parsed)
          versionsUpdated++
        }
      }

      for (const table of TABLES) {
        if (table === 'surveyVersion' && !hasVersionTable) continue
        if (table === 'surveyVersionData' && !hasDataTable) continue
        await this.rebuildIndexSchema(exec, table)
      }
    } finally {
      anchorRepo.releaseDataSource(context)
    }

    for (const table of TABLES) {
      const repo = modelManager.getRepo(table)
      if (repo?.hasIndexes?.()) {
        await repo.createIndexes(context)
      } else if (repo && typeof repo.createIndexes === 'function') {
        await repo.createIndexes(context)
      }
    }

    console.log(
      `✓ Survey version data deduplicated: ${versionsUpdated} version(s) backfilled, ` +
        `${payloadsUpdated} payload(s) updated, ${duplicatesRemoved} duplicate payload(s) removed, ` +
        `${skipped} skipped`,
    )
  }

  private async tableExists(exec: Exec, name: string): Promise<boolean> {
    const [rows] = (await exec(
      `SELECT COUNT(*) AS count FROM information_schema.tables
       WHERE table_schema = DATABASE() AND table_name = ?`,
      [name],
    )) as [Array<{ count: number }>]
    return rows[0].count > 0
  }

  private rowsOf(result: unknown): JdocRow[] {
    return (Array.isArray(result) ? (result[0] as JdocRow[]) : []) ?? []
  }

  private async readRows(exec: Exec, table: string): Promise<JdocRow[]> {
    return this.rowsOf(
      await exec(`SELECT \`${PK}\`, \`${JDOC}\` FROM \`${table}\``),
    )
  }

  private parseRow(
    row: JdocRow,
    table: string,
  ): Record<string, unknown> | null {
    try {
      const parsed =
        typeof row.jdoc === 'string'
          ? (JSON.parse(row.jdoc) as Record<string, unknown>)
          : row.jdoc
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        throw new Error('document is not an object')
      }
      return { ...parsed }
    } catch (error) {
      console.log(
        `[surveyVersionDedup] skipped malformed ${table} row ${row[PK]}: ${error.message}`,
      )
      return null
    }
  }

  private computeHash(
    parsed: Record<string, unknown>,
    row: JdocRow,
  ): string | null {
    const survey = parsed.survey
    if (!survey || typeof survey !== 'object' || Array.isArray(survey)) {
      console.log(
        `[surveyVersionDedup] skipped malformed surveyVersionData row ${row[PK]}: missing survey`,
      )
      return null
    }
    const languages = parsed.languages
    if (languages !== undefined && !Array.isArray(languages)) {
      console.log(
        `[surveyVersionDedup] skipped malformed surveyVersionData row ${row[PK]}: invalid languages`,
      )
      return null
    }
    const attributeLanguages = parsed.participantAttributeLanguages
    if (
      attributeLanguages !== undefined &&
      !Array.isArray(attributeLanguages)
    ) {
      console.log(
        `[surveyVersionDedup] skipped malformed surveyVersionData row ${row[PK]}: invalid participantAttributeLanguages`,
      )
      return null
    }
    const participantAttribute = parsed.participantAttribute
    if (
      participantAttribute !== null &&
      participantAttribute !== undefined &&
      (typeof participantAttribute !== 'object' ||
        Array.isArray(participantAttribute))
    ) {
      console.log(
        `[surveyVersionDedup] skipped malformed surveyVersionData row ${row[PK]}: invalid participantAttribute`,
      )
      return null
    }
    try {
      return generateSurveyStateHash({
        survey: survey as Record<string, unknown>,
        languages: (languages ?? []) as Array<{
          languageCode?: string | null
          data?: unknown
        }>,
        participantAttribute: participantAttribute as {
          attributes?: unknown[]
        } | null,
        participantAttributeLanguages: (attributeLanguages ?? []) as Array<{
          languageCode?: string | null
          data?: unknown
        }>,
      })
    } catch (error) {
      console.log(
        `[surveyVersionDedup] skipped malformed surveyVersionData row ${row[PK]}: ${error.message}`,
      )
      return null
    }
  }

  private async writeJdoc(
    exec: Exec,
    table: string,
    id: string,
    jdoc: Record<string, unknown>,
  ): Promise<void> {
    await exec(`UPDATE \`${table}\` SET \`${JDOC}\` = ? WHERE \`${PK}\` = ?`, [
      JSON.stringify(jdoc),
      id,
    ])
  }

  private async rebuildIndexSchema(exec: Exec, table: string): Promise<void> {
    const [indexes] = (await exec(
      `SELECT DISTINCT INDEX_NAME AS name
       FROM information_schema.STATISTICS
       WHERE TABLE_SCHEMA = DATABASE()
         AND TABLE_NAME = ?
         AND INDEX_NAME <> 'PRIMARY'`,
      [table],
    )) as [Array<{ name: string }>]
    for (const { name } of indexes) {
      await exec(`DROP INDEX \`${name}\` ON \`${table}\``)
    }

    const [columns] = (await exec(
      `SELECT COLUMN_NAME AS columnName
       FROM information_schema.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE()
         AND TABLE_NAME = ?
         AND COLUMN_NAME <> ?
         AND GENERATION_EXPRESSION <> ''`,
      [table, PK],
    )) as [Array<{ columnName: string }>]
    for (const { columnName } of columns) {
      await exec(`ALTER TABLE \`${table}\` DROP COLUMN \`${columnName}\``)
    }
  }
}

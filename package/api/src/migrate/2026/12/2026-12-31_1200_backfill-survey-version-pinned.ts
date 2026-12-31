// cspell:ignore jdoc
import { DatabasePatchInterface } from '@datacapy/migrate'
import { ModelManager, DataSourceContext } from '@datacapy/om'

/**
 * Add the explicit `pinned` flag to survey versions. Existing labelled edit
 * sessions were implicitly pinned, so migrate them to `pinned: true`; all other
 * rows get `pinned: false`. Idempotent.
 */
export default class BackfillSurveyVersionPinned implements DatabasePatchInterface {
  version = '2026-12-31_1200'
  description =
    'Add explicit pinned flag to survey versions and migrate labelled edit sessions'
  dataSourceName = 'project'

  async update(
    modelManager: ModelManager,
    context: DataSourceContext,
  ): Promise<void> {
    const repo = modelManager.getRepo('surveyVersion')
    if (!repo) throw new Error('surveyVersion repository not found')
    const ds = (await repo.getDataSource(context)) as unknown as {
      execute: (sql: string, values?: unknown[]) => Promise<unknown>
    }
    try {
      await ds.execute(
        `UPDATE \`surveyVersion\`
         SET \`jdoc\` = JSON_SET(\`jdoc\`, '$.pinned', false)
         WHERE NOT JSON_CONTAINS_PATH(\`jdoc\`, 'one', '$.pinned')`,
      )
      await ds.execute(
        `UPDATE \`surveyVersion\`
         SET \`jdoc\` = JSON_SET(\`jdoc\`, '$.pinned', true)
         WHERE JSON_UNQUOTE(JSON_EXTRACT(\`jdoc\`, '$.kind')) = 'editSession'
           AND JSON_TYPE(JSON_EXTRACT(\`jdoc\`, '$.label')) = 'STRING'
           AND JSON_UNQUOTE(JSON_EXTRACT(\`jdoc\`, '$.label')) <> ''
           AND JSON_UNQUOTE(JSON_EXTRACT(\`jdoc\`, '$.pinned')) <> 'true'`,
      )
    } finally {
      repo.releaseDataSource(context)
    }
  }
}

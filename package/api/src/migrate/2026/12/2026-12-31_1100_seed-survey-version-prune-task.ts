import { DatabasePatchInterface } from '@datacapy/migrate'
import { ModelManager } from '@datacapy/om'
import { Task } from 'veysur-common/server'

/**
 * Seed the survey version retention task: closes stale edit sessions and thins
 * old unpinned edit-session versions (ServiceSurveyVersion.pruneVersions()).
 * Idempotent.
 */
export default class SeedSurveyVersionPruneTask implements DatabasePatchInterface {
  version = '2026-12-31_1100'
  description = 'Seed survey version retention scheduled task'
  dataSourceName = 'account'

  async update(modelManager: ModelManager): Promise<void> {
    const repo = modelManager.getRepo('task')
    if (!repo) throw new Error('Task repository not found')

    const taskData: Partial<Task> = {
      name: 'Survey Version Retention',
      description:
        'Close stale edit-session versions and thin old unpinned survey versions (ServiceSurveyVersion)',
      enabled: true,
      start: new Date('2026-01-01T04:30:00.000Z'),
      interval: 3600,
      concurrency: 1,
      timeout: 30,
      task: 'surveyVersion',
      action: 'pruneVersions',
      options: {},
      failOnErrorCount: true,
      consecutiveFailures: 0,
      lastFailureAt: null,
      backedOffUntil: null,
    }

    const existing = await repo.findOne({
      task: taskData.task,
      action: taskData.action,
    })
    if (existing) {
      console.log(`⚠ Task ${taskData.name} already exists, skipping`)
      return
    }
    await repo.insertOne(taskData)
    console.log(`✓ Created task: ${taskData.name}`)
  }
}

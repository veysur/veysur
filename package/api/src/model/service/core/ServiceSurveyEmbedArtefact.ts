import { DataSourceContext } from '@datacapy/om'
import { Service } from '@datacapy/server'
import { DEFAULT_PROJECT_ID } from 'veysur-common'

import {
  RepoPublishSnapshotLanguage,
  RepoSurveyPublication,
  RepoPublishSnapshotData,
  RepoPublishSnapshot,
} from 'model'
import {
  embedArtefactKey,
  embedPointerKey,
  embedSnapshotPrefix,
  embedSurveyPrefix,
  mergePublishSnapshotLanguages,
} from 'model/common'
import {
  contextForProject,
  createStorageAdaptor,
  deleteStorageObjectsByPrefix,
  objectExists,
} from 'common'
import { isSelfHosted } from 'config/edition'
import { getStorageConfig } from './ServiceFile/FileS3Config'

const POINTER_VERSION = 1
const REFRESH_CONCURRENCY = 5

interface ProjectPointerSettings {
  settingSurveyData: unknown
  settingProjectData: unknown
  noBrandAvailable: boolean
}

export class ServiceSurveyEmbedArtefact extends Service {
  constructor() {
    super({
      name: 'surveyEmbedArtefact',
    })
  }

  /**
   * Write the immutable per-language artefacts for the live snapshot, then the
   * pointer that names it. Only removes the pointer when the survey has no live
   * publication or its live snapshot does not allow embedding.
   */
  async write({
    surveyId,
    projectId,
  }: {
    surveyId: string
    projectId: string
  }) {
    const context = contextForProject(projectId)
    const publication = await this.getRepo<RepoSurveyPublication>(
      'surveyPublication',
    ).findOne({ surveyId, stoppedAt: null }, { context })

    if (!publication) {
      await this.removePointer({ surveyId, projectId })
      return
    }

    const snapshot = await this.getRepo<RepoPublishSnapshot>(
      'publishSnapshot',
    ).findOne({ _id: publication.publishSnapshotId }, { context })
    const snapshotData = await this.getRepo<RepoPublishSnapshotData>(
      'publishSnapshotData',
    ).findOne({ publishSnapshotId: publication.publishSnapshotId }, { context })

    if (!snapshot || !snapshotData) {
      return
    }

    if (!snapshot.surveyPartial?.access?.embed) {
      await this.removePointer({ surveyId, projectId })
      return
    }

    const repoLanguage = this.getRepo<RepoPublishSnapshotLanguage>(
      'publishSnapshotLanguage',
    )
    const languageRows = await repoLanguage.find(
      { publishSnapshotId: snapshot._id },
      { context },
    )
    const languages = languageRows.map((row) => row.languageCode)
    const defaultLanguage = snapshot.surveyPartial?.language?.default ?? null

    const { publicBucket } = getStorageConfig(this.config)
    const adaptor = createStorageAdaptor(getStorageConfig(this.config))

    for (const lang of languages) {
      const key = embedArtefactKey(projectId, surveyId, snapshot._id, lang)
      if (await objectExists(adaptor, publicBucket, key)) {
        continue
      }

      const survey = await mergePublishSnapshotLanguages(
        repoLanguage,
        snapshotData.survey,
        snapshot._id,
        Array.from(new Set([lang, defaultLanguage].filter(Boolean))),
        context,
      )

      await adaptor.putObject({
        Bucket: publicBucket,
        Key: key,
        Body: JSON.stringify({
          snapshot,
          snapshotData: { ...snapshotData, survey },
        }),
        ContentType: 'application/json',
      })
    }

    await this.putPointer({
      surveyId,
      projectId,
      publication,
      snapshot,
      languages,
      projectSettings: await this.getProjectSettings(projectId, context),
    })
  }

  // Settings every pointer of a project carries, which are the same for each survey.
  private async getProjectSettings(
    projectId: string,
    context: DataSourceContext,
  ): Promise<ProjectPointerSettings> {
    const participantSnapshot =
      this.modelManager.services.surveyParticipantSnapshot
    const [settingSurveyData, settingProjectData, noBrandAvailable] =
      await Promise.all([
        participantSnapshot.getGatedSettingSurvey(projectId, context),
        participantSnapshot.getGatedSettingProject(context),
        participantSnapshot.isNoBrandAllowed(projectId),
      ])
    return { settingSurveyData, settingProjectData, noBrandAvailable }
  }

  private async putPointer({
    surveyId,
    projectId,
    publication,
    snapshot,
    languages,
    projectSettings,
  }: {
    surveyId: string
    projectId: string
    publication: { _id: string }
    snapshot: {
      _id: string
      surveyPartial?: {
        language?: { default?: string | null }
        access?: unknown
        schedule?: unknown
      }
    }
    languages: string[]
    projectSettings: ProjectPointerSettings
  }) {
    const { publicBucket } = getStorageConfig(this.config)
    await createStorageAdaptor(getStorageConfig(this.config)).putObject({
      Bucket: publicBucket,
      Key: embedPointerKey(projectId, surveyId),
      Body: JSON.stringify({
        version: POINTER_VERSION,
        surveyId,
        publishSnapshotId: snapshot._id,
        publicationId: publication._id,
        writtenAt: new Date(),
        languages,
        defaultLanguage: snapshot.surveyPartial?.language?.default ?? null,
        access: snapshot.surveyPartial?.access,
        schedule: snapshot.surveyPartial?.schedule,
        ...projectSettings,
      }),
      ContentType: 'application/json',
    })
  }

  // The callers' own work has already committed, so a storage failure here must
  // never fail it; the backfill task repairs a missing or stale artefact.
  async refresh(args: { surveyId: string; projectId: string }) {
    try {
      await this.write(args)
    } catch (error) {
      this.logger.warn(
        `Failed to write embed artefact for survey ${args.surveyId}: ${error.message}`,
      )
    }
  }

  // Live publications of the project, with the snapshot, whose snapshot allows embedding.
  private async getLiveEmbedded(projectId: string) {
    const context = contextForProject(projectId)
    const publications = await this.getRepo<RepoSurveyPublication>(
      'surveyPublication',
    ).find({ stoppedAt: null }, { context })
    if (publications.length === 0) {
      return []
    }

    const snapshots = await this.getRepo<RepoPublishSnapshot>(
      'publishSnapshot',
    ).find(
      { _id: { $in: publications.map((p) => p.publishSnapshotId) } },
      { context },
    )
    const snapshotById = new Map(
      snapshots
        .filter((snapshot) => snapshot.surveyPartial?.access?.embed)
        .map((snapshot) => [snapshot._id, snapshot]),
    )

    return publications.flatMap((publication) => {
      const snapshot = snapshotById.get(publication.publishSnapshotId)
      return snapshot ? [{ publication, snapshot }] : []
    })
  }

  private async getEmbeddedSurveyIds(projectId: string): Promise<string[]> {
    return (await this.getLiveEmbedded(projectId)).map(
      ({ publication }) => publication.surveyId,
    )
  }

  // The pointer carries the project's live survey settings and branding
  // entitlement, so it goes stale when either changes. Only the pointers are
  // rewritten: the snapshot and language artefacts cannot have changed, so the
  // snapshot data is not reloaded, and the project-wide settings are computed
  // once and the writes run a few at a time.
  async refreshProject({ projectId }: { projectId: string }) {
    try {
      const live = await this.getLiveEmbedded(projectId)
      if (live.length === 0) {
        return
      }

      const context = contextForProject(projectId)
      const languageRows = await this.getRepo<RepoPublishSnapshotLanguage>(
        'publishSnapshotLanguage',
      ).find(
        {
          publishSnapshotId: { $in: live.map(({ snapshot }) => snapshot._id) },
        },
        { context, fields: { publishSnapshotId: 1, languageCode: 1 } },
      )
      const languagesBySnapshot = new Map<string, string[]>()
      for (const row of languageRows) {
        const codes = languagesBySnapshot.get(row.publishSnapshotId) ?? []
        codes.push(row.languageCode)
        languagesBySnapshot.set(row.publishSnapshotId, codes)
      }
      const projectSettings = await this.getProjectSettings(projectId, context)

      for (let i = 0; i < live.length; i += REFRESH_CONCURRENCY) {
        await Promise.all(
          live.slice(i, i + REFRESH_CONCURRENCY).map(async (entry) => {
            try {
              await this.putPointer({
                surveyId: entry.publication.surveyId,
                projectId,
                publication: entry.publication,
                snapshot: entry.snapshot,
                languages: languagesBySnapshot.get(entry.snapshot._id) ?? [],
                projectSettings,
              })
            } catch (error) {
              this.logger.warn(
                `Failed to refresh embed pointer for survey ${entry.publication.surveyId}: ${error.message}`,
              )
            }
          }),
        )
      }
    } catch (error) {
      this.logger.warn(
        `Failed to refresh embed pointers for project ${projectId}: ${error.message}`,
      )
    }
  }

  // Scheduled task: rewrites missing artefacts and stale pointers for every
  // live, embed-enabled survey, which covers surveys published before embedding
  // existed and any publish-time write that failed.
  async repairAll(): Promise<{ repaired: number; failed: number }> {
    // Self-hosted has no `project` repo (a single, config-sourced project)
    const projects = isSelfHosted()
      ? [{ _id: DEFAULT_PROJECT_ID }]
      : ((await this.getRepo('project').find({})) as { _id: string }[])

    let repaired = 0
    let failed = 0

    for (const project of projects) {
      try {
        for (const surveyId of await this.getEmbeddedSurveyIds(project._id)) {
          try {
            await this.write({ surveyId, projectId: project._id })
            repaired++
          } catch (error) {
            failed++
            this.logger.warn(
              `Failed to repair embed artefact for survey ${surveyId}: ${error.message}`,
            )
          }
        }
      } catch (error) {
        failed++
        this.logger.warn(
          `Failed to repair embed artefacts for project ${project._id}: ${error.message}`,
        )
      }
    }

    return { repaired, failed }
  }

  async removeSnapshots({
    surveyId,
    projectId,
    publishSnapshotIds,
  }: {
    surveyId: string
    projectId: string
    publishSnapshotIds: string[]
  }) {
    try {
      const storageConfig = getStorageConfig(this.config)
      const adaptor = createStorageAdaptor(storageConfig)
      for (const publishSnapshotId of publishSnapshotIds) {
        await deleteStorageObjectsByPrefix(
          adaptor,
          storageConfig.publicBucket,
          embedSnapshotPrefix(projectId, surveyId, publishSnapshotId),
        )
      }
    } catch (error) {
      this.logger.warn(
        `Failed to remove embed artefacts for survey ${surveyId}: ${error.message}`,
      )
    }
    await this.refresh({ surveyId, projectId })
  }

  async removeSurvey({
    surveyId,
    projectId,
  }: {
    surveyId: string
    projectId: string
  }) {
    try {
      const storageConfig = getStorageConfig(this.config)
      await deleteStorageObjectsByPrefix(
        createStorageAdaptor(storageConfig),
        storageConfig.publicBucket,
        embedSurveyPrefix(projectId, surveyId),
      )
    } catch (error) {
      this.logger.warn(
        `Failed to remove embed artefacts for survey ${surveyId}: ${error.message}`,
      )
    }
  }

  async removePointer({
    surveyId,
    projectId,
  }: {
    surveyId: string
    projectId: string
  }) {
    const storageConfig = getStorageConfig(this.config)
    await createStorageAdaptor(storageConfig).deleteObject({
      Bucket: storageConfig.publicBucket,
      Key: embedPointerKey(projectId, surveyId),
    })
  }
}

export default ServiceSurveyEmbedArtefact

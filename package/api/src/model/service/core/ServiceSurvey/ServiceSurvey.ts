import { Service, ServerErrorNotFound } from '@datacapy/server'
import { Patch, Patcher, Survey } from 'veysur-common'
import { AclConditions } from 'model/entity/AclContext'
import { buildDateRangeQuery, contextForProject } from 'common'

import {
  RepoSurvey,
  RepoEmailTemplate,
  RepoSurveyLanguage,
  RepoPublishSnapshotLanguage,
  RepoSurveyParticipant,
  RepoSurveyParticipantAttribute,
  RepoSurveyParticipantAttributeLanguage,
  RepoSurveyPublication,
  RepoSurveyElement,
  RepoSurveySection,
  RepoSurveyResponse,
  RepoPublishSnapshot,
  RepoPublishSnapshotData,
  RepoSurveyVersion,
  RepoSurveyVersionData,
  ServiceProject,
} from 'model'
import type { ServiceRealtime } from '../../ServiceRealtime'
import { ServiceFileDeletion } from '../ServiceFile/ServiceFileDeletion'
import { ServiceSettingSurvey } from '../ServiceSettingSurvey'
import { ServiceSurveyLanguage } from '../ServiceSurveyLanguage'
import { ServiceSurveyTemplate } from '../ServiceSurveyTemplate'
import type { ServiceSurveyVersion } from '../ServiceSurveyVersion'
import { registerPatchHandlers } from './registerPatchHandlers'
import { AclContext } from 'model/entity/AclContext'
import type { tagsEndpoint as e } from '@datacapy/server'

/** @endpoints survey */
export class ServiceSurvey extends Service {
  constructor() {
    super({
      name: 'survey',
    })
  }

  /**
   * @route get /template/list
   * @acl projectAdmin
   */
  listTemplates({
    projectId: _projectId,
  }: {
    projectId: string & e.Header<'X-Project-Id'>
  }) {
    return this.getService<ServiceSurveyTemplate>('surveyTemplate').list()
  }

  /**
   * @route post /
   * @acl projectAdmin
   */
  async create({
    survey,
    projectId,
    aclContext,
    templateId = undefined,
  }: {
    survey: Partial<Survey> & { createdById?: string; name?: string } & e.Body
    projectId: string & e.Header<'X-Project-Id'>
    aclContext: AclContext & e.AclContext
    templateId?: string & e.Body
  }) {
    if (templateId) {
      return this.getService<ServiceSurveyTemplate>(
        'surveyTemplate',
      ).createSurvey({
        survey,
        templateId,
        projectId,
        aclContext,
      })
    }

    const context = contextForProject(projectId)
    const repo = this.getRepo<RepoSurvey>('survey')

    survey.createdById = aclContext.jwt._id

    // Clear any L10n that may have been passed in the request body — L10n is
    // stored in SurveyLanguage, not embedded in the survey document.
    const surveyName: string = survey.name ?? ''
    delete survey.title

    // Derive the three seed sections from the shared Survey model so their
    // defaults (code sequences, `<h3>` group-name markup, welcome-first /
    // thank-you-last ordering) stay in one place and match sections created
    // later through the editor.
    const seed = new Survey({ _id: survey._id })
      .ensureWelcomeSection()
      .ensureThankYouSection()
      .addSection({})
      .applySortOrder()
    const welcomeSection = seed.sections.welcome()
    const thankYouSection = seed.sections.thankYou()
    const initialGroup = seed.sections.groups()[0]

    await repo.transaction(context, async (context) => {
      await repo.create(survey, { context })
      await this.patchInContext({
        surveyId: survey._id,
        projectId,
        patches: [
          {
            type: 'section',
            action: 'create',
            data: {
              _id: welcomeSection._id,
              code: welcomeSection.code,
              kind: welcomeSection.kind,
            },
          },
          {
            type: 'section',
            action: 'create',
            data: {
              _id: initialGroup._id,
              code: initialGroup.code,
              kind: initialGroup.kind,
              name: { ...initialGroup.name },
            },
          },
          {
            type: 'section',
            action: 'create',
            data: {
              _id: thankYouSection._id,
              code: thankYouSection.code,
              kind: thankYouSection.kind,
            },
          },
          {
            type: 'survey',
            action: 'update',
            id: survey._id,
            data: {
              sectionIds: seed.sectionIds,
              title: { en: surveyName },
            },
          },
        ],
        aclContext,
        context,
      })
    })

    await this.modelManager.services.eventLog.log({
      projectId,
      action: 'survey.created',
      userId: aclContext.jwt._id,
      metadata: { surveyId: survey._id },
    })

    return survey
  }

  /**
   * @route get /
   * @acl projectAdmin
   */
  async getAll({
    projectId,
    page,
    perPage = 20,
    search,
    startDate,
    endDate,
    dateField,
  }: {
    projectId: string & e.Header<'X-Project-Id'>
    page?: number & e.Query & e.Default<1>
    perPage?: number & e.Query & e.Default<20>
    search?: string & e.Query
    startDate?: string & e.Query
    endDate?: string & e.Query
    dateField?: string & e.Query & e.Default<'createdAt'>
  }) {
    const context = contextForProject(projectId)

    // Convert to numbers (query params come as strings)
    page = Number(page)
    perPage = Number(perPage)

    page = page < 1 ? 1 : page
    perPage = perPage > 100 ? 100 : perPage

    const offset = (page - 1) * perPage

    const repo = this.getRepo<RepoSurvey>('survey')

    const query: Record<string, unknown> = {}
    if (search) {
      query.name = { $regex: search, $options: 'i' }
    }

    let timezone: string | undefined
    if (startDate || endDate) {
      const project =
        await this.getService<ServiceProject>('project').getById(projectId)
      timezone = project?.timezone
    }

    const dateQuery = buildDateRangeQuery({
      startDate,
      endDate,
      dateField,
      defaultField: 'createdAt',
      timezone,
    })
    Object.assign(query, dateQuery)

    const surveyCount = await repo.count(query, { context })

    const surveys = await repo.find(query, {
      context,
      limit: perPage,
      sort: { createdAt: -1 },
      skip: offset,
      populate: {
        createdBy: true,
      },
    })

    return { surveys, surveyCount }
  }

  /**
   * @route get /:surveyId
   * @acl projectAdmin
   */
  async getOne({
    surveyId,
    aclConditions: _aclConditions,
    projectId,
    lang,
    defaultLang,
  }: {
    surveyId: string & e.Param
    aclConditions?: AclConditions & e.AclConditions
    projectId: string & e.Header<'X-Project-Id'>
    lang?: string & e.Query
    defaultLang?: string & e.Query
  }) {
    const context = contextForProject(projectId)
    const repo = this.getRepo<RepoSurvey>('survey')
    let survey = await repo.findOne(
      {
        _id: surveyId,
      },
      {
        context,
        populate: {
          elements: true,
          sections: true,
        },
      },
    )
    if (!survey) {
      throw new ServerErrorNotFound('Survey not found')
    }
    survey = survey.applySortOrder()

    const activeLang = lang || 'en'
    const fallbackLang = defaultLang || activeLang
    const serviceSurveyLanguage =
      this.getService<ServiceSurveyLanguage>('surveyLanguage')
    return serviceSurveyLanguage.getSurveyWithLanguages(
      survey,
      projectId,
      activeLang,
      fallbackLang,
    )
  }

  /**
   * @route patch /:surveyId
   * @acl projectAdmin
   */
  async patch({
    surveyId,
    projectId,
    patches,
    originClientId = undefined,
    aclContext,
  }: {
    surveyId: string & e.Param
    projectId: string & e.Header<'X-Project-Id'>
    patches: Patch[] & e.Body
    originClientId?: string & e.Header<'X-Client-Id'>
    aclContext: AclContext & e.AclContext
  }) {
    const context = contextForProject(projectId)
    const repoSurvey = this.getRepo<RepoSurvey>('survey')
    return repoSurvey.transaction(context, (txContext) =>
      this.patchInContext({
        surveyId,
        projectId,
        patches,
        originClientId,
        aclContext,
        context: txContext,
      }),
    )
  }

  /** `patch` inside an already open transaction context (not a request input). */
  async patchInContext({
    surveyId,
    projectId,
    patches,
    originClientId = undefined,
    aclContext,
    context,
    skipVersionCapture = false,
  }: {
    surveyId: string
    projectId: string
    patches: Patch[]
    originClientId?: string
    aclContext: AclContext
    context?: ReturnType<typeof contextForProject>
    skipVersionCapture?: boolean
  }) {
    context = context ?? contextForProject(projectId)
    const repos = {
      repoSurvey: this.getRepo<RepoSurvey>('survey'),
      repoSurveyElement: this.getRepo<RepoSurveyElement>('surveyElement'),
      repoSurveySection: this.getRepo<RepoSurveySection>('surveySection'),
      repoSurveyEmailTemplate: this.getRepo<RepoEmailTemplate>('emailTemplate'),
    }
    const fileTracker = {
      filesAdded: new Set<string>(),
      filesRemoved: new Set<string>(),
    }
    const patcher = new Patcher()

    registerPatchHandlers(patcher, {
      surveyId,
      projectId,
      userId: aclContext.jwt._id,
      context,
      repos,
      fileTracker,
      getL10nService: () =>
        this.getService<ServiceSurveyLanguage>('surveyLanguage'),
    })

    await patcher.applyAll(patches)

    if (patches.length > 0 && !skipVersionCapture) {
      const versionService =
        this.getService<ServiceSurveyVersion>('surveyVersion')
      if (
        versionService &&
        typeof versionService.captureEditSessionInTransaction === 'function'
      ) {
        await versionService.captureEditSessionInTransaction({
          surveyId,
          projectId,
          context,
          aclContext,
          sessionKey: originClientId ?? null,
        })
      }
    }

    // Delete files that were net-removed (removed but not re-added in the same batch)
    const removedFileIds = new Set<string>()
    for (const fileId of fileTracker.filesRemoved) {
      if (!fileTracker.filesAdded.has(fileId)) {
        removedFileIds.add(fileId)
      }
    }

    if (removedFileIds.size > 0) {
      const serviceFileDeletion =
        this.getService<ServiceFileDeletion>('fileDeletion')
      for (const fileId of removedFileIds) {
        try {
          await serviceFileDeletion.delete({ fileId, projectId })
        } catch (error) {
          if (
            error.name !== 'ServerErrorNotFound' &&
            error.name !== 'ServerErrorBadRequest'
          ) {
            this.logger.warn(
              `Failed to delete file ${fileId} during survey patch cleanup: ${error.message}`,
            )
          }
        }
      }
    }

    // Opportunistic cleanup (1/10 chance) of orphaned question stats
    const hasStatsQuestionsPatch = patches.some(
      (patch) =>
        patch.type === 'survey' &&
        (patch.data?.stats as { questions?: unknown } | undefined)
          ?.questions !== undefined,
    )
    if (hasStatsQuestionsPatch && Math.random() < 0.1) {
      const serviceSettingSurvey =
        this.getService<ServiceSettingSurvey>('settingSurvey')
      try {
        await serviceSettingSurvey.cleanupOrphanedStats(surveyId, projectId)
      } catch (error) {
        this.logger.warn(
          `Failed to cleanup orphaned stats for survey ${surveyId}: ${error.message}`,
        )
      }
    }

    await this.getService<ServiceRealtime>('realtime').emitSurveyChanged(
      projectId,
      { surveyId, originClientId },
    )

    return true
  }

  /**
   * @route delete /:surveyId
   * @acl projectAdmin
   */
  async delete({
    surveyId,
    projectId,
    aclConditions: _aclConditions,
    aclContext,
  }: {
    surveyId: string & e.Param
    projectId: string & e.Header<'X-Project-Id'>
    aclConditions?: AclConditions & e.AclConditions
    aclContext: AclContext & e.AclContext
  }) {
    const context = contextForProject(projectId)

    const repoSurvey = this.getRepo<RepoSurvey>('survey')

    const survey = await repoSurvey.findOne(
      {
        _id: surveyId,
      },
      { context },
    )

    if (!survey) {
      throw new ServerErrorNotFound('Survey not found')
    }

    await repoSurvey.transaction(context, async (context) => {
      await this.getRepo<RepoSurveyParticipant>('surveyParticipant').deleteMany(
        { surveyId },
        { context },
      )
      await this.getRepo<RepoSurveyParticipantAttribute>(
        'surveyParticipantAttribute',
      ).deleteOne({ surveyId }, { context })
      await this.getRepo<RepoSurveyParticipantAttributeLanguage>(
        'surveyParticipantAttributeLanguage',
      ).deleteMany({ surveyId }, { context })
      await this.getRepo<RepoSurveyPublication>('surveyPublication').deleteMany(
        { surveyId },
        { context },
      )
      await this.getRepo<RepoPublishSnapshotData>(
        'publishSnapshotData',
      ).deleteMany({ 'survey._id': surveyId }, { context })
      await this.getRepo<RepoPublishSnapshot>('publishSnapshot').deleteMany(
        { surveyId },
        { context },
      )
      await this.getRepo<RepoSurveyElement>('surveyElement').deleteMany(
        { surveyId },
        { context },
      )
      await this.getRepo<RepoSurveySection>('surveySection').deleteMany(
        { surveyId },
        { context },
      )
      await this.getRepo<RepoSurveyResponse>('surveyResponse').deleteMany(
        { surveyId },
        { context },
      )
      await this.getRepo<RepoSurveyLanguage>('surveyLanguage').deleteMany(
        { surveyId },
        { context },
      )
      await this.getRepo<RepoPublishSnapshotLanguage>(
        'publishSnapshotLanguage',
      ).deleteMany({ surveyId }, { context })
      await this.getRepo<RepoSurveyVersionData>('surveyVersionData').deleteMany(
        { surveyId },
        { context },
      )
      await this.getRepo<RepoSurveyVersion>('surveyVersion').deleteMany(
        { surveyId },
        { context },
      )
      await repoSurvey.deleteOne({ _id: surveyId }, { context })
    })

    await this.modelManager.services.eventLog.log({
      projectId,
      action: 'survey.deleted',
      userId: aclContext.jwt._id,
      metadata: { surveyId },
    })

    await this.modelManager.services.surveyParticipantCache.invalidateSurvey(
      projectId,
      surveyId,
    )

    await this.modelManager.services.surveyEmbedArtefact.removeSurvey({
      surveyId,
      projectId,
    })

    const serviceFileDeletion =
      this.getService<ServiceFileDeletion>('fileDeletion')
    try {
      await serviceFileDeletion.bulkDeleteForSurvey({
        surveyId,
        projectId,
      })
      await serviceFileDeletion.bulkDeleteForResponses({
        surveyId,
        projectId,
      })
    } catch (error) {
      this.logger.warn(
        `Failed to delete S3 files for survey ${surveyId}: ${error.message}`,
      )
    }
  }
}

export default ServiceSurvey

import { DataSourceRedis } from '@datacapy/om'
import {
  Service,
  ServerErrorForbidden,
  ServerErrorBadRequest,
} from '@datacapy/server'
import {
  SurveyResponse,
  SurveyResponseValidator,
  PublishSnapshotData,
  anonymisedTimestamp,
  isSurveyQuestion,
  isGroupSection,
} from 'veysur-common'

import {
  RepoSurveyResponse,
  RepoPublishSnapshotData,
  ServiceSurveyCompletionEmail,
} from 'model'
import { truncateIp } from 'model/common'
import { assertBotVerified } from 'model/service/botProtection'
import { contextForProject } from 'common'
import type { RedisTwoTierCache } from 'service/cache/RedisTwoTierCache'
import { createRedisTwoTierCache } from 'service/cache/createRedisTwoTierCache'
import { AclContext } from 'model/entity/AclContext'
import type { tagsEndpoint as e } from '@datacapy/server'

const SNAPSHOT_CACHE_TTL_MS = 10 * 60 * 1000
const SNAPSHOT_CACHE_TTL_SECONDS = 10 * 60
const SNAPSHOT_CACHE_MAX_ENTRIES = 50

/** @endpoints surveyParticipantResponse */
export class ServiceSurveyParticipantResponse extends Service {
  private snapshotCache?: Promise<RedisTwoTierCache<PublishSnapshotData>>

  constructor() {
    super({
      name: 'surveyParticipantResponse',
    })
  }

  /**
   * Called before persisting the first answer to a response, so a subclass can
   * reject the write (e.g. a response limit was reached). No-op in core. Extension seam.
   */
  protected async onResponseFirstAnswerGuard(
    _projectId: string,
  ): Promise<void> {}

  /**
   * Called after the first answer to a response has been persisted, so a
   * subclass can record usage. No-op in core. Extension seam.
   */
  protected async onResponseFirstAnswerRecorded(
    _projectId: string,
  ): Promise<void> {}

  /**
   * @route get /:surveyId
   * @acl participant
   */
  async get({
    aclContext,
  }: {
    surveyId?: string & e.Param
    aclContext: AclContext & e.AclContext
  }) {
    const { surveyId, publishSnapshotId, projectId } = aclContext

    const context = contextForProject(projectId)
    const repo = this.getRepo<RepoSurveyResponse>('surveyResponse')

    const idData = this.getIdData(aclContext)

    const response = await repo.findOne(
      {
        surveyId,
        publishSnapshotId,
        ...idData,
      },
      { context },
    )

    return (response && { response }) || null
  }

  /**
   * @route post /:surveyId
   * @acl participant
   * @error PlanLimitExceededError 402
   */
  async save({
    response,
    aclContext,
    ip = null,
    referrerUrl = null,
  }: {
    surveyId?: string & e.Param
    response: Partial<Omit<SurveyResponse, 'answers'>> & {
      answers?: Record<string, unknown>
    } & e.Body
    aclContext: AclContext & e.AclContext
    ip?: string & e.Request<'ip'>
    referrerUrl?: string & e.Header<'Referer'>
  }) {
    const {
      surveyId,
      publishSnapshotId,
      publicationId,
      projectId,
      participantId,
      sessionId,
    } = aclContext

    assertBotVerified(aclContext.jwt)

    const context = contextForProject(projectId)
    const repo = this.getRepo<RepoSurveyResponse>('surveyResponse')

    const idData = this.getIdData(aclContext)

    const query = {
      surveyId,
      publishSnapshotId,
      ...idData,
    }

    const existingResponse = await repo.findOne(query, { context })

    const isCompleting = !!response.completedAt
    const isFirstAnswer =
      Object.keys(response.answers ?? {}).length > 0 &&
      !existingResponse?.startedAt

    if (isFirstAnswer) {
      await this.onResponseFirstAnswerGuard(projectId)
    }

    const repoSnapshotData = this.getRepo<RepoPublishSnapshotData>(
      'publishSnapshotData',
    )
    // Needed on every save: its settings (anonymous, ip, referrerUrl,
    // timestamp) gate what may be written to the response.
    const snapshotData = await (
      await this.getSnapshotCache()
    ).getOrLoad(`${projectId}:${publishSnapshotId}`, () =>
      repoSnapshotData.findOne({ publishSnapshotId }, { context }),
    )
    const anonymous = !!snapshotData?.survey?.access?.anonymous

    if (isCompleting) {
      if (snapshotData?.survey?.elements) {
        const validator = new SurveyResponseValidator()
        const questions = Array.from(snapshotData.survey.elements).filter(
          isSurveyQuestion,
        )
        const sections = Array.from(snapshotData.survey.sections).filter(
          isGroupSection,
        )
        const result = await validator.validate(
          questions,
          response.answers ?? {},
          {
            sections,
            language: response.language,
            defaultLanguage: snapshotData.survey.language?.default,
            anonymous,
          },
        )
        if (!result.isValid) {
          throw new ServerErrorBadRequest({
            ref: 'SURVEY_RESPONSE_VALIDATION',
            key: 'error.responseValidationFailed',
            userMessage: 'Survey response validation failed.',
            errors: result.errors,
          })
        }
      }
    }

    if (existingResponse) {
      if (existingResponse.completed) {
        throw new ServerErrorForbidden({
          ref: 'SURVEY_COMPLETED',
          userMessage: 'The survey was completed already.',
        })
      }

      delete response.sessionId
      delete response.participantId
      delete response.publishSnapshotId
      delete response.surveyId

      // Refresh publicationId to whatever the current JWT carries — an
      // unchanged-snapshot republish resolves to the new live publication,
      // so submission proceeds tagged with it rather than the stale one.
      response.publicationId = publicationId

      // Merge incoming randomisation seeds rather than overwriting — seeds must
      // never be deleted once set so that any question order can be reproduced.
      const incomingSeeds = response.randomSeeds || {}
      delete response.randomSeeds
      const mergedSeeds = {
        ...existingResponse.randomSeeds,
        ...incomingSeeds,
      }

      response.completed = isCompleting

      if (anonymous) {
        // No real time is recorded for an anonymous survey — every timestamp
        // is the fixed sentinel so it cannot be correlated with any external
        // record of when the participant took the survey.
        response.createdAt = anonymisedTimestamp()
        response.updatedAt = anonymisedTimestamp()
        response.startedAt =
          existingResponse.startedAt ??
          (isFirstAnswer ? anonymisedTimestamp() : null)
        response.completedAt = isCompleting ? anonymisedTimestamp() : null
        response.ip = null
        response.referrerUrl = null
      } else {
        response.completedAt =
          isCompleting && snapshotData?.survey?.data?.timestamp
            ? new Date()
            : null
        response.startedAt =
          existingResponse.startedAt ?? (isFirstAnswer ? new Date() : null)
      }

      await repo.updateOne(
        query,
        { $set: { ...response, randomSeeds: mergedSeeds } },
        { context },
      )
    } else {
      // An anonymous survey never records the participant id — the opaque
      // sessionId is the only identifier stored on the response.
      response.sessionId = sessionId
      response.participantId = anonymous ? null : participantId
      response.publishSnapshotId = publishSnapshotId
      response.publicationId = publicationId
      response.surveyId = surveyId

      const dataSettings = snapshotData?.survey?.data
      if (!anonymous && dataSettings?.ip && ip) {
        response.ip = dataSettings.anonymiseIp ? truncateIp(ip) : ip
      }
      if (!anonymous && dataSettings?.referrerUrl && referrerUrl) {
        response.referrerUrl = referrerUrl
      }

      response.completed = isCompleting

      if (anonymous) {
        response.ip = null
        response.referrerUrl = null
        response.createdAt = anonymisedTimestamp()
        response.updatedAt = anonymisedTimestamp()
        response.startedAt = isFirstAnswer ? anonymisedTimestamp() : null
        response.completedAt = isCompleting ? anonymisedTimestamp() : null
      } else {
        response.completedAt =
          isCompleting && dataSettings?.timestamp ? new Date() : null
        response.startedAt = isFirstAnswer ? new Date() : null
      }

      await repo.insertOne(response, { context })
    }

    if (isFirstAnswer) {
      await this.onResponseFirstAnswerRecorded(projectId)
    }

    if (response.completed) {
      await this.modelManager.services.eventLog.log({
        projectId,
        action: 'response.submitted',
        userId: aclContext.participantId,
        metadata: { surveyId, publicationId, publishSnapshotId },
      })

      try {
        const serviceSurveyCompletionEmail =
          this.getService<ServiceSurveyCompletionEmail>('surveyCompletionEmail')
        await serviceSurveyCompletionEmail.sendCompletionEmails({
          projectId,
          surveyId,
          publishSnapshotId,
          participantId,
          sessionId,
          response,
        })
      } catch (error) {
        // Completion emails must never fail the participant's submission.
        this.logger.log('Failed to send survey completion emails', {
          error,
          surveyId,
          projectId,
        })
      }
    }

    return response
  }

  /**
   * A published snapshot never changes, so the cache only bounds memory and how
   * long a deleted snapshot keeps being served. L1 is per pod; L2 in Redis
   * (the shared `cacheDb` datasource) spares each pod a database load.
   */
  private getSnapshotCache() {
    return (this.snapshotCache ??= this.createSnapshotCache())
  }

  private createSnapshotCache() {
    const redis =
      (this.modelManager?.dataSources?.['cacheDb'] as DataSourceRedis) ?? null
    return createRedisTwoTierCache<PublishSnapshotData>(
      {
        collectionName: 'publishSnapshotCache',
        l1TtlMs: SNAPSHOT_CACHE_TTL_MS,
        l2TtlSeconds: SNAPSHOT_CACHE_TTL_SECONDS,
        maxEntries: SNAPSHOT_CACHE_MAX_ENTRIES,
        invalidationChannel: 'publishSnapshotCache:invalidate',
      },
      redis,
      this.logger,
    )
  }

  getIdData(aclContext) {
    const { participantId, sessionId } = aclContext
    const idData =
      (participantId && { participantId }) ||
      (sessionId && { sessionId }) ||
      null
    if (!idData) {
      throw new ServerErrorBadRequest({
        message: 'No session id or participant id specified',
      })
    }
    return idData
  }
}

export default ServiceSurveyParticipantResponse

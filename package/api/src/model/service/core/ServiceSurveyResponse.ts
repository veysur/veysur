import { Service, ServerErrorNotFound } from '@datacapy/server'
import { DataSourceContext } from '@datacapy/om'
import { SurveyResponse, anonymisedTimestamp } from 'veysur-common'

import { buildDateRangeQuery, contextForProject } from 'common'
import {
  findMatchingParticipants,
  buildResponseSearchQuery,
  buildCompletedFilter,
} from 'model/common'
import {
  RepoSurveyResponse,
  RepoSurveyParticipant,
  RepoPublishSnapshotData,
  ServiceProject,
} from 'model'
import { AclContext } from 'model/entity/AclContext'
import { ServiceFileDeletion } from './ServiceFile/ServiceFileDeletion'
import type { tagsEndpoint as e } from '@datacapy/server'

/** @endpoints surveyResponse */
export class ServiceSurveyResponse extends Service {
  constructor() {
    super({
      name: 'surveyResponse',
    })
  }

  /**
   * True when the survey the given snapshot was taken from has the anonymous
   * access setting enabled — in which case no participant id or real timestamp
   * may be written to a response for that snapshot.
   */
  private async isSnapshotAnonymous(
    publishSnapshotId: string,
    context: DataSourceContext,
  ): Promise<boolean> {
    if (!publishSnapshotId) return false
    const snapshot = await this.getRepo<RepoPublishSnapshotData>(
      'publishSnapshotData',
    ).findOne({ publishSnapshotId }, { context })
    return !!snapshot?.survey?.access?.anonymous
  }

  /**
   * Manually created (admin) responses never count toward any plan-level
   * response usage limit a deployment may enforce, regardless of
   * completion status — this method intentionally never calls a usage guard.
   * @route post /:surveyId/:publishSnapshotId
   * @acl projectAdmin
   */
  async create({
    response,
    surveyId,
    publishSnapshotId,
    publicationId = null,
    projectId,
    aclContext,
  }: {
    response: Partial<SurveyResponse> & { createdById?: string } & e.Body
    surveyId: string & e.Param
    publishSnapshotId: string & e.Param
    publicationId?: string & e.Body
    projectId: string & e.Header<'X-Project-Id'>
    aclContext: AclContext & e.AclContext
  }) {
    const context = contextForProject(projectId)
    const repo = this.getRepo<RepoSurveyResponse>('surveyResponse')

    response.surveyId = surveyId
    response.publishSnapshotId = publishSnapshotId
    response.publicationId = publicationId || null
    response.createdById = aclContext.jwt._id

    if (await this.isSnapshotAnonymous(publishSnapshotId, context)) {
      // Applied to `response` itself so the DB row and the returned body agree.
      response.participantId = null
      response.sessionId = null
      response.ip = null
      response.referrerUrl = null
      response.createdAt = anonymisedTimestamp()
      response.updatedAt = anonymisedTimestamp()
      if (response.startedAt) {
        response.startedAt = anonymisedTimestamp()
      }
      if (response.completedAt || response.completed) {
        response.completedAt = anonymisedTimestamp()
      }
    }

    const surveyResponse = new SurveyResponse(response)
    await repo.insertOne(surveyResponse, { context })

    return response
  }

  /**
   * @route get /:surveyId/:responseId
   * @acl projectAdmin
   */
  async getOne({
    responseId,
    surveyId,
    projectId,
  }: {
    responseId: string & e.Param
    surveyId: string & e.Param
    projectId: string & e.Header<'X-Project-Id'>
  }) {
    const context = contextForProject(projectId)
    const repo = this.getRepo<RepoSurveyResponse>('surveyResponse')
    const response = await repo.findOne(
      {
        _id: responseId,
        surveyId,
      },
      {
        context,
        populate: {
          participant: true,
          publication: true,
          snapshot: true,
        },
      },
    )
    if (!response) {
      throw new ServerErrorNotFound('Survey response not found')
    }
    return response
  }

  /**
   * @route get /:surveyId
   * @acl projectAdmin
   */
  async getAll({
    surveyId,
    publishSnapshotId,
    publicationId,
    projectId,
    page = 1,
    perPage = 20,
    completed,
    startDate,
    endDate,
    dateField,
    search,
    merged,
  }: {
    surveyId: string & e.Param
    publishSnapshotId?: string & e.Query
    publicationId?: string & e.Query
    projectId: string & e.Header<'X-Project-Id'>
    page?: number & e.Query & e.Default<1>
    perPage?: number & e.Query & e.Default<20>
    completed?: string & e.Query
    startDate?: string & e.Query
    endDate?: string & e.Query
    dateField?: string & e.Query
    search?: string & e.Query
    merged?: string & e.Query
  }) {
    const context = contextForProject(projectId)

    // Convert to numbers (query params come as strings)
    page = Number(page)
    perPage = Number(perPage)

    page = page < 1 ? 1 : page
    perPage = perPage > 100 ? 100 : perPage

    const offset = (page - 1) * perPage

    const repo = this.getRepo<RepoSurveyResponse>('surveyResponse')

    // Build query with optional filters
    const query: Record<string, unknown> = {
      surveyId,
    }

    if (publishSnapshotId) {
      query.publishSnapshotId = publishSnapshotId
    }

    if (publicationId) {
      if (publicationId === 'NO_PUBLICATION') {
        query.publicationId = null
      } else {
        query.publicationId = publicationId
      }
    }

    const orConditions: Record<string, unknown>[] = []

    // Filter by completed status
    if (completed === 'completed') {
      orConditions.push(buildCompletedFilter())
    }

    // Filter by merged status
    if (merged === 'merged') {
      query['merge.fromSnapshotId'] = { $ne: null }
    } else if (merged === 'notMerged') {
      query.$nor = [{ 'merge.fromSnapshotId': { $ne: null } }]
    }

    // Apply date range filter using shared utility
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

    // Search functionality
    if (search?.trim()) {
      const repoParticipant =
        this.getRepo<RepoSurveyParticipant>('surveyParticipant')

      // Find participants matching search criteria
      const participantIds = await findMatchingParticipants({
        search,
        surveyId,
        repoParticipant,
        context,
      })

      // Build response search query
      orConditions.push({
        $or: buildResponseSearchQuery(search, participantIds),
      })
    }

    if (orConditions.length === 1) {
      Object.assign(query, orConditions[0])
    } else if (orConditions.length > 1) {
      query.$and = orConditions
    }

    const responseCount = await repo.count(query, {
      context,
      skipValidation: !!search,
    })

    const response = await repo.find(query, {
      context,
      limit: perPage,
      sort: { createdAt: -1 },
      skip: offset,
      populate: {
        participant: true,
      },
      skipValidation: !!search,
    })

    return {
      response,
      responseCount,
    }
  }

  /**
   * @route put /:surveyId/:responseId
   * @acl projectAdmin
   */
  async update({
    responseId,
    surveyId,
    projectId,
    response,
  }: {
    responseId: string & e.Param
    surveyId: string & e.Param
    projectId: string & e.Header<'X-Project-Id'>
    response: Partial<SurveyResponse> & { createdById?: string } & e.Body
  }) {
    const context = contextForProject(projectId)
    const repo = this.getRepo<RepoSurveyResponse>('surveyResponse')
    const existing = await repo.findOne(
      { _id: responseId, surveyId },
      { context },
    )

    delete response._id
    delete response.surveyId
    delete response.publishSnapshotId
    delete response.createdAt

    if (await this.isSnapshotAnonymous(existing?.publishSnapshotId, context)) {
      // Keep the response unlinkable and timeless however it is edited.
      response.participantId = null
      response.sessionId = null
      response.ip = null
      response.referrerUrl = null
      response.updatedAt = anonymisedTimestamp()
      if ('startedAt' in response && response.startedAt) {
        response.startedAt = anonymisedTimestamp()
      }
      if (response.completedAt || response.completed) {
        response.completedAt = anonymisedTimestamp()
      }
    } else {
      response.updatedAt = new Date()
    }

    await repo.updateOne(
      {
        _id: responseId,
        surveyId,
      },
      { $set: response },
      { context },
    )

    return true
  }

  /**
   * @route delete /:surveyId/:responseId
   * @acl projectAdmin
   */
  async delete({
    responseId,
    surveyId,
    projectId,
  }: {
    responseId: string & e.Param
    surveyId: string & e.Param
    projectId: string & e.Header<'X-Project-Id'>
  }) {
    const context = contextForProject(projectId)
    const repo = this.getRepo<RepoSurveyResponse>('surveyResponse')

    // Support comma-separated IDs for bulk delete
    const ids = responseId.includes(',')
      ? responseId.split(',').map((id: string) => id.trim())
      : [responseId]

    const query =
      ids.length === 1
        ? { _id: ids[0], surveyId }
        : { _id: { $in: ids }, surveyId }
    const toDelete = await repo.find(query, { context })
    await repo.deleteMany(query, { context })

    try {
      await this.getService<ServiceFileDeletion>(
        'fileDeletion',
      ).bulkDeleteForResponses({
        projectId,
        surveyId,
        responseIds: toDelete.map((response) => String(response._id)),
      })
    } catch (error) {
      this.logger.warn(
        `Failed to delete response files for survey ${surveyId}: ${error.message}`,
      )
    }

    return { deletedCount: toDelete.length }
  }

  async getForParticipant({ aclContext }) {
    const { surveyId, publishSnapshotId, projectId, participantId, sessionId } =
      aclContext

    const context = contextForProject(projectId)
    const repo = this.getRepo<RepoSurveyResponse>('surveyResponse')

    const response = await repo.findOne(
      {
        surveyId,
        publishSnapshotId,
        participantId,
        sessionId,
      },
      { context },
    )

    return (response && { response }) || null
  }
}

export default ServiceSurveyResponse

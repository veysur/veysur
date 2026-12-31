import {
  Service,
  ServerErrorNotFound,
  ServerErrorInternal,
} from '@datacapy/server'
import {
  Survey,
  SurveyCompare,
  MergeOptions,
  MergeResult,
  mergeSurveyLanguageIntoSurvey,
} from 'veysur-common'

import { parsePaginationParams, contextForProject } from 'common'
import { mergePublishSnapshotLanguages } from 'model/common'
import {
  RepoSurvey,
  RepoSettingSurvey,
  RepoSurveyLanguage,
  RepoPublishSnapshotLanguage,
  RepoSurveyParticipantAttribute,
  RepoPublishSnapshotParticipantAttribute,
  RepoSurveyParticipantAttributeLanguage,
  RepoPublishSnapshotParticipantAttributeLanguage,
  RepoPublishSnapshot,
  RepoPublishSnapshotData,
  RepoSurveyResponse,
  RepoSurveyPublication,
} from 'model'

import { ServiceResponseMerge } from './ServiceResponseMerge'
import { FileReference } from './ServiceFile/FileReference'
import { ServiceFileDeletion } from './ServiceFile/ServiceFileDeletion'
import { RepoFile } from 'model'
import { AclConditions } from 'model/entity/AclContext'
import type { tagsEndpoint as e } from '@datacapy/server'

/** @endpoints publishSnapshot */
export class ServicePublishSnapshot extends Service {
  constructor() {
    super({
      name: 'publishSnapshot',
    })
  }

  /**
   * Extract all file IDs from survey data
   */
  private extractFileIdsFromSurvey(
    survey: Survey | null | undefined,
  ): string[] {
    const fileIds: string[] = []

    // NOTE: SurveyAnswerOption has no `.files` field — the historical shape
    // this function targeted no longer exists, so it always returns an
    // empty array. Preserved as dead code to avoid changing runtime
    // behaviour as part of a type-only cleanup.
    if (!survey || !survey.elements.questions()) {
      return fileIds
    }

    return fileIds
  }

  /**
   * @route get /:surveyId
   * @acl projectAdmin
   */
  async getAll({
    surveyId,
    projectId,
    page,
    perPage,
  }: {
    surveyId: string & e.Param
    projectId: string & e.Header<'X-Project-Id'>
    page?: number & e.Query & e.Default<1>
    perPage?: number & e.Query & e.Default<10>
  }) {
    const context = contextForProject(projectId)
    const pagination = parsePaginationParams(page, perPage, { perPage: 10 })
    page = pagination.page
    perPage = pagination.perPage

    const offset = (page - 1) * perPage

    const repo = this.getRepo<RepoPublishSnapshot>('publishSnapshot')

    const query = {
      surveyId,
    }

    const snapshotCount = await repo.count(query, { context })

    const snapshots = await repo.find(query, {
      context,
      fields: {
        survey: 0,
      },
      limit: perPage,
      sort: { createdAt: -1 },
      offset,
      populate: {
        createdBy: true,
        publications: true,
        responseCount: true,
      },
    })

    return { snapshots, snapshotCount }
  }

  /**
   * @route post /:surveyId/delete-many
   * @acl projectAdmin
   */
  async deleteMany({
    surveyId,
    publishSnapshotIds,
    projectId,
    aclConditions: _aclConditions,
  }: {
    surveyId: string & e.Param
    publishSnapshotIds: string[] & e.Body
    projectId: string & e.Header<'X-Project-Id'>
    aclConditions?: AclConditions & e.AclConditions
  }) {
    const context = contextForProject(projectId)
    const repoPublishSnapshot =
      this.getRepo<RepoPublishSnapshot>('publishSnapshot')
    const repoPublishSnapshotData = this.getRepo<RepoPublishSnapshotData>(
      'publishSnapshotData',
    )
    const repoSurveyResponse =
      this.getRepo<RepoSurveyResponse>('surveyResponse')
    const repoSurveyPublication =
      this.getRepo<RepoSurveyPublication>('surveyPublication')

    // Collect file IDs from each snapshot (populated inside the transaction, used after commit)
    const snapshotFileMap = new Map<string, string[]>()
    const allFileIdsSet = new Set<string>()
    const deletedResponseIds: string[] = []

    await repoPublishSnapshot.transaction(context, async (context) => {
      // A deadlock retry re-runs this body, so drop what a rolled-back attempt collected.
      deletedResponseIds.length = 0
      // Verify all snapshots exist and belong to the project
      const snapshots = await repoPublishSnapshot.find(
        {
          _id: { $in: publishSnapshotIds },
          surveyId,
        },
        { context },
      )

      if (snapshots.length !== publishSnapshotIds.length) {
        throw new ServerErrorNotFound('One or more survey snapshots not found')
      }

      for (const publishSnapshotId of publishSnapshotIds) {
        const snapshotData = await repoPublishSnapshotData.findOne(
          {
            publishSnapshotId,
          },
          { context },
        )
        if (snapshotData) {
          const fileIds = this.extractFileIdsFromSurvey(snapshotData.survey)
          snapshotFileMap.set(publishSnapshotId, fileIds)
          fileIds.forEach((fileId) => allFileIdsSet.add(fileId))
        }
      }

      // Stop any active publications for these snapshots
      await repoSurveyPublication.updateMany(
        {
          publishSnapshotId: { $in: publishSnapshotIds },
          stoppedAt: null,
        },
        {
          $set: {
            stoppedAt: new Date(),
          },
        },
        { context },
      )

      const responseQuery = {
        publishSnapshotId: { $in: publishSnapshotIds },
        surveyId,
      }
      const responses = await repoSurveyResponse.find(responseQuery, {
        context,
      })
      deletedResponseIds.push(...responses.map((r) => String(r._id)))
      await repoSurveyResponse.deleteMany(responseQuery, { context })

      await repoPublishSnapshotData.deleteMany(
        {
          publishSnapshotId: { $in: publishSnapshotIds },
        },
        { context },
      )

      await this.getRepo<RepoPublishSnapshotLanguage>(
        'publishSnapshotLanguage',
      ).deleteMany(
        { publishSnapshotId: { $in: publishSnapshotIds } },
        { context },
      )

      await this.getRepo<RepoPublishSnapshotParticipantAttribute>(
        'publishSnapshotParticipantAttribute',
      ).deleteMany(
        { publishSnapshotId: { $in: publishSnapshotIds } },
        { context },
      )

      await this.getRepo<RepoPublishSnapshotParticipantAttributeLanguage>(
        'publishSnapshotParticipantAttributeLanguage',
      ).deleteMany(
        { publishSnapshotId: { $in: publishSnapshotIds } },
        { context },
      )

      await repoPublishSnapshot.deleteMany(
        {
          _id: { $in: publishSnapshotIds },
          surveyId,
        },
        { context },
      )
    })

    // Remove file references for each snapshot (outside the transaction)
    const repoFile = this.getRepo<RepoFile>('file')

    for (const publishSnapshotId of publishSnapshotIds) {
      const fileIds = snapshotFileMap.get(publishSnapshotId) || []

      for (const fileId of fileIds) {
        try {
          await FileReference.removeFileReference(
            repoFile,
            fileId,
            'publishSnapshotData',
            publishSnapshotId,
            context,
          )
        } catch (error) {
          this.logger.warn(
            `Failed to remove reference for file ${fileId}: ${error.message}`,
          )
        }
      }
    }

    // Try to delete each unique file (will only succeed if no more references)
    const serviceFileDeletion =
      this.getService<ServiceFileDeletion>('fileDeletion')
    for (const fileId of allFileIdsSet) {
      try {
        await serviceFileDeletion.delete({ fileId, projectId })
      } catch (error) {
        // File still has references or other error - that's fine
        if (!error.message?.includes('referenced by other entities')) {
          this.logger.warn(`Could not delete file ${fileId}: ${error.message}`)
        }
      }
    }

    try {
      await serviceFileDeletion.bulkDeleteForResponses({
        projectId,
        surveyId,
        responseIds: deletedResponseIds,
      })
    } catch (error) {
      this.logger.warn(
        `Failed to delete response files for survey ${surveyId}: ${error.message}`,
      )
    }

    await this.modelManager.services.surveyParticipantCache.invalidateSurvey(
      projectId,
      surveyId,
    )

    await this.modelManager.services.surveyEmbedArtefact.removeSnapshots({
      surveyId,
      projectId,
      publishSnapshotIds,
    })

    return { success: true, deletedCount: publishSnapshotIds.length }
  }

  /**
   * @route get /:surveyId/:publishSnapshotId
   * @acl projectAdmin
   */
  async get({
    surveyId,
    publishSnapshotId,
    projectId,
    aclConditions: _aclConditions,
  }: {
    surveyId: string & e.Param
    publishSnapshotId: string & e.Param
    projectId: string & e.Header<'X-Project-Id'>
    aclConditions?: AclConditions & e.AclConditions
  }) {
    const context = contextForProject(projectId)
    const repoPublishSnapshot =
      this.getRepo<RepoPublishSnapshot>('publishSnapshot')
    const repoPublishSnapshotData = this.getRepo<RepoPublishSnapshotData>(
      'publishSnapshotData',
    )

    const snapshot = await repoPublishSnapshot.findOne(
      {
        _id: publishSnapshotId,
        surveyId,
      },
      {
        context,
        fields: {
          survey: 0,
        },
      },
    )

    if (!snapshot) {
      throw new ServerErrorNotFound('Survey snapshot not found')
    }

    // Load full survey data from RepoPublishSnapshotDataData
    const snapshotData = await repoPublishSnapshotData.findOne(
      {
        publishSnapshotId,
      },
      { context },
    )

    const defaultLang = snapshot.surveyPartial?.language?.default
    const repoPublishSnapshotLanguage =
      this.getRepo<RepoPublishSnapshotLanguage>('publishSnapshotLanguage')
    const survey = await mergePublishSnapshotLanguages(
      repoPublishSnapshotLanguage,
      snapshotData.survey,
      publishSnapshotId,
      [defaultLang].filter(Boolean),
      context,
    )

    return { snapshot, snapshotData: { ...snapshotData, survey } }
  }

  /**
   * @route patch /:surveyId/:publishSnapshotId
   * @acl projectAdmin
   */
  async update({
    surveyId,
    publishSnapshotId,
    projectId,
    label,
    notes,
    aclConditions: _aclConditions,
  }: {
    surveyId: string & e.Param
    publishSnapshotId: string & e.Param
    projectId: string & e.Header<'X-Project-Id'>
    label?: string & e.Body
    notes?: string & e.Body
    aclConditions?: AclConditions & e.AclConditions
  }) {
    const context = contextForProject(projectId)
    const repo = this.getRepo<RepoPublishSnapshot>('publishSnapshot')

    const snapshot = await repo.findOne(
      {
        _id: publishSnapshotId,
        surveyId,
      },
      { context },
    )

    if (!snapshot) {
      throw new ServerErrorNotFound('Survey snapshot not found')
    }

    const updateData: { label?: string | null; notes?: string | null } = {}
    if (label !== undefined) {
      updateData.label = label
    }
    if (notes !== undefined) {
      updateData.notes = notes
    }

    await repo.updateOne(
      {
        _id: publishSnapshotId,
        surveyId,
      },
      {
        $set: updateData,
      },
      { context },
    )

    const updatedSnapshot = await repo.findOne(
      {
        _id: publishSnapshotId,
        surveyId,
      },
      {
        context,
        fields: {
          survey: 0,
        },
      },
    )

    return { snapshot: updatedSnapshot }
  }

  /**
   * @route get /:surveyId/compare/:snapshotIdA/:snapshotIdB
   * @acl projectAdmin
   */
  async compare({
    surveyId,
    snapshotIdA,
    snapshotIdB,
    projectId,
    aclConditions: _aclConditions,
  }: {
    surveyId: string & e.Param
    snapshotIdA: string & e.Param
    snapshotIdB: string & e.Param
    projectId: string & e.Header<'X-Project-Id'>
    aclConditions?: AclConditions & e.AclConditions
  }) {
    const context = contextForProject(projectId)
    const repoPublishSnapshot =
      this.getRepo<RepoPublishSnapshot>('publishSnapshot')
    const repoPublishSnapshotData = this.getRepo<RepoPublishSnapshotData>(
      'publishSnapshotData',
    )
    const repoPublishSnapshotLanguage =
      this.getRepo<RepoPublishSnapshotLanguage>('publishSnapshotLanguage')

    // Verify both snapshots exist and belong to the project
    const snapshotA = await repoPublishSnapshot.findOne(
      {
        _id: snapshotIdA,
        surveyId,
      },
      { context },
    )

    if (!snapshotA) {
      throw new ServerErrorNotFound('First survey snapshot not found')
    }

    const snapshotB = await repoPublishSnapshot.findOne(
      {
        _id: snapshotIdB,
        surveyId,
      },
      { context },
    )

    if (!snapshotB) {
      throw new ServerErrorNotFound('Second survey snapshot not found')
    }

    // Load full survey data for both snapshots
    const snapshotDataA = await repoPublishSnapshotData.findOne(
      { publishSnapshotId: snapshotIdA },
      { context },
    )

    if (!snapshotDataA) {
      throw new ServerErrorNotFound('First survey snapshot data not found')
    }

    const snapshotDataB = await repoPublishSnapshotData.findOne(
      { publishSnapshotId: snapshotIdB },
      { context },
    )

    if (!snapshotDataB) {
      throw new ServerErrorNotFound('Second survey snapshot data not found')
    }

    // Load all language snapshots for both sides and merge before compare
    const [langSnapshotsA, langSnapshotsB] = await Promise.all([
      repoPublishSnapshotLanguage.find(
        { publishSnapshotId: snapshotIdA },
        { context },
      ),
      repoPublishSnapshotLanguage.find(
        { publishSnapshotId: snapshotIdB },
        { context },
      ),
    ])

    const surveyA = langSnapshotsA.length
      ? mergeSurveyLanguageIntoSurvey(snapshotDataA.survey, langSnapshotsA)
      : snapshotDataA.survey
    const surveyB = langSnapshotsB.length
      ? mergeSurveyLanguageIntoSurvey(snapshotDataB.survey, langSnapshotsB)
      : snapshotDataB.survey

    // Load participant attributes from snapshot records
    const repoParticipantAttributeSnapshot =
      this.getRepo<RepoPublishSnapshotParticipantAttribute>(
        'publishSnapshotParticipantAttribute',
      )

    const [attrDocA, attrDocB] = await Promise.all([
      repoParticipantAttributeSnapshot.findOne(
        { publishSnapshotId: snapshotIdA },
        { context },
      ),
      repoParticipantAttributeSnapshot.findOne(
        { publishSnapshotId: snapshotIdB },
        { context },
      ),
    ])

    // Fall back to live data only for pre-migration snapshots that have no attribute snapshot record
    const repoSurveyParticipantAttribute =
      this.getRepo<RepoSurveyParticipantAttribute>('surveyParticipantAttribute')
    const participantAttributeDocFallback =
      attrDocA === null && attrDocB === null
        ? await repoSurveyParticipantAttribute.findOne(
            { surveyId },
            { context },
          )
        : null

    const participantAttributesA =
      attrDocA?.attributes ?? participantAttributeDocFallback?.attributes ?? []
    const participantAttributesB =
      attrDocB?.attributes ?? participantAttributeDocFallback?.attributes ?? []

    // Compare the surveys using SurveyCompare
    const surveyCompare = new SurveyCompare()
    const comparisonResult = surveyCompare.compare(
      surveyA,
      surveyB,
      participantAttributesA,
      participantAttributesB,
    )

    return {
      snapshotA: {
        _id: snapshotA._id,
        label: snapshotA.label,
        notes: snapshotA.notes,
        createdAt: snapshotA.createdAt,
      },
      snapshotB: {
        _id: snapshotB._id,
        label: snapshotB.label,
        notes: snapshotB.notes,
        createdAt: snapshotB.createdAt,
      },
      comparison: comparisonResult,
    }
  }

  /**
   * Find existing snapshot with matching content hash
   *
   * @param surveyId - Survey to search within
   * @param contentHash - Hash to match
   * @returns Snapshot if found, null otherwise
   */
  async findByContentHash(
    surveyId: string,
    contentHash: string,
    projectId: string,
  ) {
    const context = contextForProject(projectId)
    const repoPublishSnapshot =
      this.getRepo<RepoPublishSnapshot>('publishSnapshot')
    const repoPublishSnapshotData = this.getRepo<RepoPublishSnapshotData>(
      'publishSnapshotData',
    )

    const snapshot = await repoPublishSnapshot.findOne(
      {
        surveyId,
        contentHash,
      },
      {
        context,
        sort: { createdAt: -1 }, // Most recent first
      },
    )

    if (!snapshot) return null

    const snapshotData = await repoPublishSnapshotData.findOne(
      {
        publishSnapshotId: snapshot._id,
      },
      { context },
    )

    if (!snapshotData) return null

    return { snapshot, snapshotData }
  }

  /**
   * @route get /:surveyId/compare-with-current/:publishSnapshotId
   * @acl projectAdmin
   */
  async compareWithCurrent({
    surveyId,
    publishSnapshotId,
    projectId,
    aclConditions: _aclConditions,
  }: {
    surveyId: string & e.Param
    publishSnapshotId: string & e.Param
    projectId: string & e.Header<'X-Project-Id'>
    aclConditions?: AclConditions & e.AclConditions
  }) {
    const context = contextForProject(projectId)
    const repoSurvey = this.getRepo<RepoSurvey>('survey')
    const repoSettingSurvey = this.getRepo<RepoSettingSurvey>('settingSurvey')
    const repoSurveyLanguage =
      this.getRepo<RepoSurveyLanguage>('surveyLanguage')
    const repoPublishSnapshotLanguage =
      this.getRepo<RepoPublishSnapshotLanguage>('publishSnapshotLanguage')
    const repoPublishSnapshot =
      this.getRepo<RepoPublishSnapshot>('publishSnapshot')
    const repoPublishSnapshotData = this.getRepo<RepoPublishSnapshotData>(
      'publishSnapshotData',
    )

    // Load the current editing survey state
    const currentSurvey = await repoSurvey.findOne(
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

    if (!currentSurvey) {
      throw new ServerErrorNotFound('Survey not found')
    }

    // Load survey settings to resolve defaults
    const settingSurvey = await repoSettingSurvey.findOne({}, { context })

    if (!settingSurvey) {
      throw new ServerErrorInternal('Setting survey not found')
    }

    // Verify snapshot exists and belongs to the project
    const snapshot = await repoPublishSnapshot.findOne(
      {
        _id: publishSnapshotId,
        surveyId,
      },
      { context },
    )

    if (!snapshot) {
      throw new ServerErrorNotFound('Survey snapshot not found')
    }

    // Load full survey data for the snapshot
    const snapshotData = await repoPublishSnapshotData.findOne(
      { publishSnapshotId },
      { context },
    )

    if (!snapshotData) {
      throw new ServerErrorNotFound('Survey snapshot data not found')
    }

    // Load all languages for both sides in parallel
    const [currentLanguages, snapshotLanguages] = await Promise.all([
      repoSurveyLanguage.find({ surveyId }, { context }),
      repoPublishSnapshotLanguage.find({ publishSnapshotId }, { context }),
    ])

    // Snapshot side: load from snapshot record (fall back to live for pre-migration snapshots)
    const repoParticipantAttributeSnapshot =
      this.getRepo<RepoPublishSnapshotParticipantAttribute>(
        'publishSnapshotParticipantAttribute',
      )
    const repoParticipantAttributeLangSnapshot =
      this.getRepo<RepoPublishSnapshotParticipantAttributeLanguage>(
        'publishSnapshotParticipantAttributeLanguage',
      )

    // Current (live) side: always load from live repo
    const repoSurveyParticipantAttribute =
      this.getRepo<RepoSurveyParticipantAttribute>('surveyParticipantAttribute')
    const repoSurveyParticipantAttributeLang =
      this.getRepo<RepoSurveyParticipantAttributeLanguage>(
        'surveyParticipantAttributeLanguage',
      )

    const [
      snapshotAttrDoc,
      liveAttributeDoc,
      snapshotAttrLanguages,
      currentAttrLanguages,
    ] = await Promise.all([
      repoParticipantAttributeSnapshot.findOne(
        { publishSnapshotId },
        { context },
      ),
      repoSurveyParticipantAttribute.findOne({ surveyId }, { context }),
      repoParticipantAttributeLangSnapshot.find(
        { publishSnapshotId },
        { context },
      ),
      repoSurveyParticipantAttributeLang.find({ surveyId }, { context }),
    ])

    const snapshotParticipantAttributes =
      snapshotAttrDoc?.attributes ?? liveAttributeDoc?.attributes ?? []
    const currentParticipantAttributes = liveAttributeDoc?.attributes ?? []

    // Merge all languages into both surveys for a full comparison
    const currentSurveyMerged = currentLanguages.length
      ? mergeSurveyLanguageIntoSurvey(currentSurvey, currentLanguages)
      : currentSurvey
    const snapshotSurveyMerged = snapshotLanguages.length
      ? mergeSurveyLanguageIntoSurvey(snapshotData.survey, snapshotLanguages)
      : snapshotData.survey

    // Normalize both sides with publishPrep before comparing
    const currentSurveyPrepped = currentSurveyMerged.publishPrep(settingSurvey)
    const snapshotSurveyPrepped =
      snapshotSurveyMerged.publishPrep(settingSurvey)

    // Compare the snapshot (A) to the current editing state (B)
    const surveyCompare = new SurveyCompare()
    const comparisonResult = surveyCompare.compare(
      snapshotSurveyPrepped,
      currentSurveyPrepped,
      snapshotParticipantAttributes,
      currentParticipantAttributes,
      snapshotAttrLanguages,
      currentAttrLanguages,
    )

    return {
      snapshot: {
        _id: snapshot._id,
        label: snapshot.label,
        notes: snapshot.notes,
        createdAt: snapshot.createdAt,
      },
      current: {
        _id: currentSurvey._id,
        name: currentSurvey.name,
        updatedAt: currentSurvey.updatedAt,
      },
      comparison: comparisonResult,
    }
  }

  /**
   * Merge responses from source snapshot to target snapshot
   *
   * Delegates to ServiceResponseMerge for orchestration.
   * This method maintains backward compatibility for existing callers.
   *
   * @see ServiceResponseMerge.merge() for implementation details
   * @route post /:surveyId/:targetSnapshotId/merge-from/:sourceSnapshotId
   * @acl projectAdmin
   */
  async mergeSnapshots({
    surveyId,
    targetSnapshotId,
    sourceSnapshotId,
    targetPublicationId,
    sourcePublicationId,
    projectId,
    aclConditions,
    options = {},
  }: {
    surveyId: string & e.Param
    targetSnapshotId: string & e.Param
    sourceSnapshotId: string & e.Param
    targetPublicationId?: string
    sourcePublicationId?: string
    projectId: string & e.Header<'X-Project-Id'>
    aclConditions: AclConditions & e.AclConditions
    options?: MergeOptions & e.Body
  }): Promise<MergeResult> {
    const mergeService = this.getService<ServiceResponseMerge>('responseMerge')

    return mergeService.merge({
      surveyId,
      targetSnapshotId,
      sourceSnapshotId,
      targetPublicationId,
      sourcePublicationId,
      projectId,
      aclConditions,
      options,
    })
  }
}

export default ServicePublishSnapshot

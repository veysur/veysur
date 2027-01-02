import { Service, ServerErrorNotFound } from '@datacapy/server'
import { DataSourceContext, DuplicateKeyError } from '@datacapy/om'
import { genUniqueId } from '@datacapy/id'
import {
  DEFAULT_PROJECT_ID,
  DEFAULT_SURVEY_VERSION_RETENTION,
  PINNED_SURVEY_VERSION_KINDS,
  Survey,
  SurveyCompare,
  SurveyLanguage,
  SurveyParticipantAttribute,
  SurveyParticipantAttributeLanguage,
  SurveyVersion,
  SurveyVersionData,
  SurveyVersionKind,
  SurveyVersionPinnedReason,
  SurveyVersionProvenance,
  SURVEY_VERSION_RETENTION_DAYS,
  SURVEY_VERSION_THIN_AFTER_DAYS,
  isSurveyVersionPinned,
  surveyVersionPinnedReason,
} from 'veysur-common'

import { contextForProject, parsePaginationParams } from 'common'
import { isSelfHosted } from 'config/edition'
import {
  RepoFile,
  RepoSurvey,
  RepoSurveyElement,
  RepoSurveyLanguage,
  RepoSurveyParticipantAttribute,
  RepoSurveyParticipantAttributeLanguage,
  RepoSurveySection,
  RepoSurveyVersion,
  RepoSurveyVersionData,
} from 'model'
import {
  loadPublishSnapshotState,
  loadSettingSurvey,
  loadSurveyState,
  stateToComparableSurvey,
  SurveyState,
} from 'model/common'
import { FileReference } from './ServiceFile/FileReference'
import { ServiceRealtime } from '../ServiceRealtime'
import type { ServiceSurveyParticipantCache } from './ServiceSurveyParticipantCache'
import { AclConditions, AclContext } from 'model/entity/AclContext'
import type { tagsEndpoint as e } from '@datacapy/server'

const EDIT_SESSION_IDLE_MS = 10 * 60 * 1000

function withRetentionFields(
  version: SurveyVersion,
): SurveyVersion & { pinnedReason: SurveyVersionPinnedReason } {
  return {
    ...version,
    pinned: isSurveyVersionPinned(version),
    pinnedReason: surveyVersionPinnedReason(version),
  }
}

type CaptureOptions = {
  surveyId: string
  projectId: string
  context: DataSourceContext
  aclContext: AclContext
  kind: SurveyVersionKind
  label?: string | null
  notes?: string | null
  sourceVersionId?: string | null
  publishSnapshotId?: string | null
  sessionKey?: string | null
  provenance?: SurveyVersionProvenance | null
  closeOpenEditSessions?: boolean
}

/** @endpoints surveyVersion */
export class ServiceSurveyVersion extends Service {
  constructor() {
    super({ name: 'surveyVersion' })
  }

  private versions() {
    return this.getRepo<RepoSurveyVersion>('surveyVersion')
  }

  private versionData() {
    return this.getRepo<RepoSurveyVersionData>('surveyVersionData')
  }

  private async getVersionDataFor(
    surveyId: string,
    stateHash: string,
    context: DataSourceContext,
  ): Promise<SurveyVersionData | null> {
    if (!stateHash) return null
    return this.versionData().findOne({ surveyId, stateHash }, { context })
  }

  private stateFromData(
    data: SurveyVersionData,
    contentHash: string,
    stateHash?: string,
  ): SurveyState {
    return {
      survey: data.survey,
      languages: data.languages ?? [],
      participantAttribute: data.participantAttribute ?? null,
      participantAttributeLanguages: data.participantAttributeLanguages ?? [],
      contentHash,
      stateHash: data.stateHash ?? stateHash ?? '',
    }
  }

  private async ensureVersionData(
    surveyId: string,
    state: SurveyState,
    context: DataSourceContext,
  ): Promise<SurveyVersionData> {
    const repo = this.versionData()
    const existing = await repo.findOne(
      { surveyId, stateHash: state.stateHash },
      { context },
    )
    if (existing) return existing
    const now = new Date()
    const data = new SurveyVersionData({
      _id: genUniqueId(),
      surveyId,
      stateHash: state.stateHash,
      survey: state.survey,
      languages: state.languages,
      participantAttribute: state.participantAttribute,
      participantAttributeLanguages: state.participantAttributeLanguages,
      createdAt: now,
      updatedAt: now,
    })
    try {
      await repo.insertOne(data, { context })
      return data
    } catch (error) {
      const conflict =
        error instanceof DuplicateKeyError ||
        (error as { code?: string })?.code === 'ER_DUP_ENTRY' ||
        (error as { errno?: number })?.errno === 1062
      if (conflict) {
        const raced = await repo.findOne(
          { surveyId, stateHash: state.stateHash },
          { context },
        )
        if (raced) return raced
      }
      throw error
    }
  }

  private async deleteVersionDataIfUnused(
    surveyId: string,
    stateHash: string,
    context: DataSourceContext,
  ): Promise<void> {
    if (!stateHash) return
    const references = await this.versions().count(
      { surveyId, stateHash },
      { context },
    )
    if (references === 0) {
      await this.versionData().deleteOne({ surveyId, stateHash }, { context })
    }
  }

  private async removeVersionFileReferences(
    versionId: string,
    state: SurveyState,
    context: DataSourceContext,
  ): Promise<void> {
    const repoFile = this.getRepo<RepoFile>('file')
    if (!repoFile) return
    const fileIds = this.collectStateFileIds(state)
    for (const fileId of fileIds) {
      try {
        await FileReference.removeFileReference(
          repoFile,
          fileId,
          'surveyVersion',
          versionId,
          context,
        )
      } catch (error) {
        this.logger.warn(
          `Failed to remove version file reference for ${fileId}: ${error.message}`,
        )
      }
    }
  }

  private async deleteVersionRecord(
    version: SurveyVersion,
    context: DataSourceContext,
  ): Promise<void> {
    const data = version.stateHash
      ? await this.getVersionDataFor(
          version.surveyId,
          version.stateHash,
          context,
        )
      : null
    if (data) {
      await this.removeVersionFileReferences(
        version._id,
        this.stateFromData(data, version.contentHash, version.stateHash),
        context,
      )
    }
    await this.versions().deleteOne({ _id: version._id }, { context })
    if (version.stateHash) {
      await this.deleteVersionDataIfUnused(
        version.surveyId,
        version.stateHash,
        context,
      )
    }
  }

  private async findVersionPreceding(
    session: SurveyVersion,
    context: DataSourceContext,
  ): Promise<SurveyVersion | null> {
    return this.versions().findOne(
      {
        surveyId: session.surveyId,
        _id: { $ne: session._id },
        createdAt: { $lte: session.createdAt },
      },
      { context, sort: { createdAt: -1 } },
    )
  }

  /** Returns true when a net-zero edit session was removed rather than closed. */
  private async closeEditSession(
    session: SurveyVersion,
    closedAt: Date,
    context: DataSourceContext,
  ): Promise<boolean> {
    if (session.kind === 'editSession' && session.stateHash) {
      const preceding = await this.findVersionPreceding(session, context)
      if (preceding && preceding.stateHash === session.stateHash) {
        await this.deleteVersionRecord(session, context)
        return true
      }
    }
    await this.versions().updateOne(
      { _id: session._id },
      { $set: { closedAt } },
      { context },
    )
    return false
  }

  /** Latest version for a survey: an open edit session first, otherwise the most recent closed version. */
  async findLatestVersion(
    surveyId: string,
    context: DataSourceContext,
  ): Promise<SurveyVersion | null> {
    const repo = this.versions()
    const open = await repo.findOne(
      { surveyId, kind: 'editSession', closedAt: null },
      { context, sort: { updatedAt: -1 } },
    )
    if (open) return open
    return repo.findOne(
      { surveyId, closedAt: { $ne: null } },
      { context, sort: { createdAt: -1 } },
    )
  }

  private async createVersionRecords(
    options: CaptureOptions,
    state: SurveyState,
    closedAt: Date | null,
    existingVersion?: SurveyVersion,
  ): Promise<SurveyVersion> {
    const now = new Date()
    const repoVersion = this.versions()
    const version = new SurveyVersion({
      _id: existingVersion?._id ?? genUniqueId(),
      surveyId: options.surveyId,
      createdById: existingVersion?.createdById ?? options.aclContext.jwt._id,
      kind: options.kind,
      pinned: existingVersion?.pinned ?? false,
      label: options.label ?? existingVersion?.label ?? null,
      notes: options.notes ?? existingVersion?.notes ?? null,
      contentHash: state.contentHash,
      stateHash: state.stateHash,
      sourceVersionId:
        options.sourceVersionId ?? existingVersion?.sourceVersionId ?? null,
      publishSnapshotId:
        options.publishSnapshotId ?? existingVersion?.publishSnapshotId ?? null,
      sessionKey: options.sessionKey ?? existingVersion?.sessionKey ?? null,
      provenance: options.provenance ?? existingVersion?.provenance ?? null,
      createdAt: existingVersion?.createdAt ?? now,
      updatedAt: now,
      closedAt,
    })

    const existingData = existingVersion
      ? await this.getVersionDataFor(
          options.surveyId,
          existingVersion.stateHash,
          options.context,
        )
      : null

    await this.ensureVersionData(options.surveyId, state, options.context)

    if (existingVersion) {
      await repoVersion.updateOne(
        { _id: existingVersion._id },
        {
          $set: {
            contentHash: version.contentHash,
            stateHash: version.stateHash,
            updatedAt: version.updatedAt,
            closedAt: version.closedAt,
          },
        },
        { context: options.context },
      )
      if (
        existingVersion.stateHash &&
        existingVersion.stateHash !== state.stateHash
      ) {
        await this.deleteVersionDataIfUnused(
          options.surveyId,
          existingVersion.stateHash,
          options.context,
        )
      }
    } else {
      await repoVersion.insertOne(version, { context: options.context })
    }

    await this.syncFileReferences({
      versionId: version._id,
      newState: state,
      oldState: existingData
        ? this.stateFromData(
            existingData,
            existingVersion.contentHash,
            existingVersion.stateHash,
          )
        : null,
      context: options.context,
    })

    return version
  }

  /** Capture a version in its own transaction. */
  async captureVersion(
    options: Omit<CaptureOptions, 'context'>,
  ): Promise<SurveyVersion> {
    const context = contextForProject(options.projectId)
    return this.versions().transaction(context, (txContext) =>
      this.captureVersionInTransaction({ ...options, context: txContext }),
    )
  }

  /** Capture a version inside the caller's transaction. */
  async captureVersionInTransaction(
    options: CaptureOptions,
  ): Promise<SurveyVersion> {
    if (options.closeOpenEditSessions) {
      await this.closeOpenEditSessionsInTransaction({
        surveyId: options.surveyId,
        context: options.context,
      })
    }
    const state = await loadSurveyState(this, options.surveyId, options.context)
    const latest = await this.findLatestVersion(
      options.surveyId,
      options.context,
    )
    if (
      options.kind === 'agentTurn' &&
      latest &&
      latest.stateHash === state.stateHash
    ) {
      return latest
    }
    if (
      options.kind === 'publish' &&
      latest &&
      latest.kind === 'publish' &&
      latest.stateHash === state.stateHash &&
      (latest.publishSnapshotId ?? null) === (options.publishSnapshotId ?? null)
    ) {
      return latest
    }
    const closedAt = options.kind === 'editSession' ? null : new Date()
    return this.createVersionRecords(options, state, closedAt)
  }

  /** Capture or update the open edit session version for one client session. */
  async captureEditSessionInTransaction({
    surveyId,
    projectId,
    context,
    aclContext,
    sessionKey,
  }: {
    surveyId: string
    projectId: string
    context: DataSourceContext
    aclContext: AclContext
    sessionKey: string | null
  }): Promise<SurveyVersion> {
    const now = new Date()
    const repoVersion = this.versions()
    const effectiveKey = sessionKey ?? `user:${aclContext.jwt._id}`
    let open = await repoVersion.findOne(
      {
        surveyId,
        kind: 'editSession',
        sessionKey: effectiveKey,
        closedAt: null,
      },
      { context, sort: { updatedAt: -1 } },
    )

    if (
      open &&
      now.getTime() - open.updatedAt.getTime() > EDIT_SESSION_IDLE_MS
    ) {
      await this.closeEditSession(open, open.updatedAt, context)
      open = null
    }

    const state = await loadSurveyState(this, surveyId, context)
    const latest = await this.findLatestVersion(surveyId, context)
    if (latest && latest.stateHash === state.stateHash) {
      if (open) {
        await repoVersion.updateOne(
          { _id: open._id },
          { $set: { updatedAt: now } },
          { context },
        )
        return new SurveyVersion({ ...open, updatedAt: now })
      }
      return latest
    }

    return this.createVersionRecords(
      {
        surveyId,
        projectId,
        context,
        aclContext,
        kind: 'editSession',
        sessionKey: effectiveKey,
      },
      state,
      null,
      open ?? undefined,
    )
  }

  async closeOpenEditSessionsInTransaction({
    surveyId,
    context,
  }: {
    surveyId: string
    context: DataSourceContext
  }): Promise<number> {
    const sessions = await this.versions().find(
      { surveyId, kind: 'editSession', closedAt: null },
      { context },
    )
    const closedAt = new Date()
    for (const session of sessions) {
      await this.closeEditSession(session, closedAt, context)
    }
    return sessions.length
  }

  /**
   * List version metadata for a survey.
   * @route get /:surveyId
   * @acl projectAdmin
   */
  async getAll({
    surveyId,
    projectId,
    page,
    perPage = 20,
    kind,
    search,
    actorId,
    pinnedOnly,
    aclConditions: _aclConditions,
  }: {
    surveyId: string & e.Param
    projectId: string & e.Header<'X-Project-Id'>
    page?: number & e.Query & e.Default<1>
    perPage?: number & e.Query & e.Default<20>
    kind?: SurveyVersionKind & e.Query
    search?: string & e.Query
    actorId?: string & e.Query
    pinnedOnly?: boolean & e.Query
    aclConditions?: AclConditions & e.AclConditions
  }) {
    const context = contextForProject(projectId)
    const pagination = parsePaginationParams(page, perPage, { perPage: 20 })
    const query: Record<string, unknown> = { surveyId }
    if (kind) query.kind = kind
    if (actorId) query.createdById = actorId
    const searchText = search?.trim()
    if (searchText) {
      query.$or = [
        { label: { $regex: searchText, $options: 'i' } },
        { notes: { $regex: searchText, $options: 'i' } },
      ]
    }
    if (pinnedOnly) {
      query.$and = [
        {
          $or: [
            { kind: { $in: [...PINNED_SURVEY_VERSION_KINDS] } },
            { pinned: true },
          ],
        },
      ]
    }

    const repo = this.versions()
    const versionCount = await repo.count(query, { context })
    const versions = await repo.find(query, {
      context,
      limit: pagination.perPage,
      skip: (pagination.page - 1) * pagination.perPage,
      sort: { createdAt: -1 },
      populate: { createdBy: true },
    })
    return {
      versions: versions.map((version) => withRetentionFields(version)),
      versionCount,
      retention: { ...DEFAULT_SURVEY_VERSION_RETENTION },
    }
  }

  /**
   * Get one version with its full data.
   * @route get /:surveyId/:versionId
   * @acl projectAdmin
   */
  async get({
    surveyId,
    versionId,
    projectId,
    aclConditions: _aclConditions,
  }: {
    surveyId: string & e.Param
    versionId: string & e.Param
    projectId: string & e.Header<'X-Project-Id'>
    aclConditions?: AclConditions & e.AclConditions
  }) {
    const context = contextForProject(projectId)
    const version = await this.versions().findOne(
      { _id: versionId, surveyId },
      { context, populate: { createdBy: true } },
    )
    if (!version) throw new ServerErrorNotFound('Survey version not found')
    const versionData = await this.getVersionDataFor(
      surveyId,
      version.stateHash,
      context,
    )
    return { version: withRetentionFields(version), versionData }
  }

  /**
   * Update a version's label and notes.
   * @route patch /:surveyId/:versionId
   * @acl projectAdmin
   */
  async update({
    surveyId,
    versionId,
    projectId,
    label,
    notes,
    pinned,
    aclConditions: _aclConditions,
  }: {
    surveyId: string & e.Param
    versionId: string & e.Param
    projectId: string & e.Header<'X-Project-Id'>
    label?: string & e.Body
    notes?: string & e.Body
    pinned?: boolean & e.Body
    aclConditions?: AclConditions & e.AclConditions
  }) {
    const context = contextForProject(projectId)
    const repo = this.versions()
    const version = await repo.findOne(
      { _id: versionId, surveyId },
      { context },
    )
    if (!version) throw new ServerErrorNotFound('Survey version not found')
    const update: Record<string, unknown> = { updatedAt: new Date() }
    if (label !== undefined) update.label = label
    if (notes !== undefined) update.notes = notes
    if (pinned !== undefined) update.pinned = pinned
    await repo.updateOne({ _id: versionId }, { $set: update }, { context })
    const updated = await repo.findOne(
      { _id: versionId },
      { context, populate: { createdBy: true } },
    )
    return {
      version: updated ? withRetentionFields(updated) : updated,
    }
  }

  /**
   * Compare two versions.
   * @route get /:surveyId/compare/:versionIdA/:versionIdB
   * @acl projectAdmin
   */
  async compare({
    surveyId,
    versionIdA,
    versionIdB,
    projectId,
    aclConditions: _aclConditions,
  }: {
    surveyId: string & e.Param
    versionIdA: string & e.Param
    versionIdB: string & e.Param
    projectId: string & e.Header<'X-Project-Id'>
    aclConditions?: AclConditions & e.AclConditions
  }) {
    const context = contextForProject(projectId)
    const [versionA, versionB] = await Promise.all([
      this.getVersionState(surveyId, versionIdA, context),
      this.getVersionState(surveyId, versionIdB, context),
    ])
    const settingSurvey = await loadSettingSurvey(this, context)
    const stateA = stateToComparableSurvey(versionA.state, settingSurvey)
    const stateB = stateToComparableSurvey(versionB.state, settingSurvey)
    const comparison = new SurveyCompare().compare(
      stateA.survey,
      stateB.survey,
      stateA.participantAttributes,
      stateB.participantAttributes,
      stateA.participantAttributeLanguages,
      stateB.participantAttributeLanguages,
    )
    return {
      versionA: this.versionRef(versionA.version),
      versionB: this.versionRef(versionB.version),
      comparison,
    }
  }

  /**
   * Compare a version with the current draft.
   * @route get /:surveyId/compare-with-current/:versionId
   * @acl projectAdmin
   */
  async compareWithCurrent({
    surveyId,
    versionId,
    projectId,
    aclConditions: _aclConditions,
  }: {
    surveyId: string & e.Param
    versionId: string & e.Param
    projectId: string & e.Header<'X-Project-Id'>
    aclConditions?: AclConditions & e.AclConditions
  }) {
    const context = contextForProject(projectId)
    const version = await this.getVersionState(surveyId, versionId, context)
    const currentState = await loadSurveyState(this, surveyId, context)
    const repoSurvey = this.getRepo<RepoSurvey>('survey')
    const currentSurvey = await repoSurvey.findOne(
      { _id: surveyId },
      { context },
    )
    if (!currentSurvey) throw new ServerErrorNotFound('Survey not found')
    const settingSurvey = await loadSettingSurvey(this, context)
    const versionComparable = stateToComparableSurvey(
      version.state,
      settingSurvey,
    )
    const currentComparable = stateToComparableSurvey(
      currentState,
      settingSurvey,
    )
    const comparison = new SurveyCompare().compare(
      versionComparable.survey,
      currentComparable.survey,
      versionComparable.participantAttributes,
      currentComparable.participantAttributes,
      versionComparable.participantAttributeLanguages,
      currentComparable.participantAttributeLanguages,
    )
    return {
      version: this.versionRef(version.version),
      current: {
        _id: currentSurvey._id,
        name: currentSurvey.name,
        updatedAt: currentSurvey.updatedAt,
      },
      comparison,
    }
  }

  /**
   * Compare a version with a publish snapshot.
   */
  async compareWithPublishSnapshot({
    surveyId,
    versionId,
    publishSnapshotId,
    projectId,
  }: {
    surveyId: string
    versionId: string
    publishSnapshotId: string
    projectId: string
  }) {
    const context = contextForProject(projectId)
    const version = await this.getVersionState(surveyId, versionId, context)
    const snapshotState = await loadPublishSnapshotState(
      this,
      surveyId,
      publishSnapshotId,
      context,
    )
    const settingSurvey = await loadSettingSurvey(this, context)
    const versionComparable = stateToComparableSurvey(
      version.state,
      settingSurvey,
    )
    const snapshotComparable = stateToComparableSurvey(
      snapshotState,
      settingSurvey,
    )
    return new SurveyCompare().compare(
      versionComparable.survey,
      snapshotComparable.survey,
      versionComparable.participantAttributes,
      snapshotComparable.participantAttributes,
      versionComparable.participantAttributeLanguages,
      snapshotComparable.participantAttributeLanguages,
    )
  }

  /**
   * Delete a version and its data, releasing its file references.
   * @route delete /:surveyId/:versionId
   * @acl projectAdmin
   */
  async delete({
    surveyId,
    versionId,
    projectId,
    aclConditions: _aclConditions,
  }: {
    surveyId: string & e.Param
    versionId: string & e.Param
    projectId: string & e.Header<'X-Project-Id'>
    aclConditions?: AclConditions & e.AclConditions
  }) {
    const context = contextForProject(projectId)
    const version = await this.versions().findOne(
      { _id: versionId, surveyId },
      { context },
    )
    if (!version) throw new ServerErrorNotFound('Survey version not found')
    await this.deleteVersionRecord(version, context)
    return { success: true }
  }

  /**
   * Restore a version into the live survey, recording a new restore version.
   * @route post /:surveyId/:versionId/restore
   * @acl projectAdmin
   */
  async restore({
    surveyId,
    versionId,
    projectId,
    aclContext,
    aclConditions: _aclConditions,
  }: {
    surveyId: string & e.Param
    versionId: string & e.Param
    projectId: string & e.Header<'X-Project-Id'>
    aclContext: AclContext & e.AclContext
    aclConditions?: AclConditions & e.AclConditions
  }) {
    const context = contextForProject(projectId)
    const repoSurvey = this.getRepo<RepoSurvey>('survey')
    let restoredVersion: SurveyVersion
    let previousVersionId: string | null = null

    await repoSurvey.transaction(context, async (txContext) => {
      const previous = await this.findLatestVersion(surveyId, txContext)
      previousVersionId = previous?._id ?? null
      const source = await this.getVersionState(surveyId, versionId, txContext)
      await this.closeOpenEditSessionsInTransaction({
        surveyId,
        context: txContext,
      })
      await this.applyStateToSurvey({
        surveyId,
        state: source.state,
        context: txContext,
      })
      restoredVersion = await this.captureVersionInTransaction({
        surveyId,
        projectId,
        context: txContext,
        aclContext,
        kind: 'restore',
        sourceVersionId: versionId,
        label: source.version.label,
        notes: source.version.notes,
      })
    })

    await this.getService<ServiceRealtime>('realtime').emitSurveyChanged(
      projectId,
      { surveyId },
    )
    await this.getService<ServiceSurveyParticipantCache>(
      'surveyParticipantCache',
    ).invalidateSurvey(projectId, surveyId)

    return {
      version: restoredVersion!,
      restoredFrom: versionId,
      previousVersionId,
    }
  }

  private versionRef(version: SurveyVersion) {
    return {
      _id: version._id,
      kind: version.kind,
      label: version.label,
      notes: version.notes,
      createdAt: version.createdAt,
      sourceVersionId: version.sourceVersionId,
      publishSnapshotId: version.publishSnapshotId,
    }
  }

  private async getVersionState(
    surveyId: string,
    versionId: string,
    context: DataSourceContext,
  ): Promise<{ version: SurveyVersion; state: SurveyState }> {
    const version = await this.versions().findOne(
      { _id: versionId, surveyId },
      { context },
    )
    if (!version) throw new ServerErrorNotFound('Survey version not found')
    const data = await this.getVersionDataFor(
      surveyId,
      version.stateHash,
      context,
    )
    if (!data) throw new ServerErrorNotFound('Survey version data not found')
    return {
      version,
      state: this.stateFromData(data, version.contentHash, version.stateHash),
    }
  }

  private async applyStateToSurvey({
    surveyId,
    state,
    context,
  }: {
    surveyId: string
    state: SurveyState
    context: DataSourceContext
  }): Promise<void> {
    const repoSurvey = this.getRepo<RepoSurvey>('survey')
    const repoSection = this.getRepo<RepoSurveySection>('surveySection')
    const repoElement = this.getRepo<RepoSurveyElement>('surveyElement')
    const repoLanguage = this.getRepo<RepoSurveyLanguage>('surveyLanguage')
    const repoAttr = this.getRepo<RepoSurveyParticipantAttribute>(
      'surveyParticipantAttribute',
    )
    const repoAttrLanguage =
      this.getRepo<RepoSurveyParticipantAttributeLanguage>(
        'surveyParticipantAttributeLanguage',
      )

    await repoSurvey.deleteOne({ _id: surveyId }, { context })
    await Promise.all([
      repoSection.deleteMany({ surveyId }, { context }),
      repoElement.deleteMany({ surveyId }, { context }),
      repoLanguage.deleteMany({ surveyId }, { context }),
      repoAttr.deleteOne({ surveyId }, { context }),
      repoAttrLanguage.deleteMany({ surveyId }, { context }),
    ])

    const survey = new Survey({
      ...state.survey,
      _id: surveyId,
      updatedAt: new Date(),
    })
    await repoSurvey.create(survey, { context })

    for (const language of state.languages) {
      await repoLanguage.insertOne(
        new SurveyLanguage({
          _id: genUniqueId(),
          surveyId,
          languageCode: language.languageCode,
          data: language.data,
        }),
        { context },
      )
    }

    if (state.participantAttribute) {
      await repoAttr.insertOne(
        new SurveyParticipantAttribute({
          surveyId,
          attributes: state.participantAttribute.attributes,
        }),
        { context },
      )
      for (const attributeLanguage of state.participantAttributeLanguages) {
        await repoAttrLanguage.insertOne(
          new SurveyParticipantAttributeLanguage({
            surveyId,
            languageCode: attributeLanguage.languageCode,
            data: attributeLanguage.data,
          }),
          { context },
        )
      }
    }

    const fileIds = this.collectStateFileIds(state)
    if (fileIds.size > 0) {
      await this.getRepo<RepoFile>('file').updateMany(
        { _id: { $in: [...fileIds] }, deletedAt: { $ne: null } },
        { $set: { deletedAt: null, updatedAt: new Date() } },
        { context },
      )
    }
  }

  private collectStateFileIds(state: SurveyState): Set<string> {
    // Version data stores the survey with sections/elements and languages in
    // the same shapes the publish snapshot capture uses.
    const survey = new Survey(state.survey)
    const fileIds = new Set<string>()
    for (const question of survey.elements?.questionList() ?? []) {
      for (const option of question.answerOptions ?? []) {
        if (option.image && typeof option.image === 'object') {
          for (const value of Object.values(option.image)) {
            const entry = value as { fileId?: string } | null
            if (entry?.fileId) fileIds.add(entry.fileId)
          }
        }
      }
    }
    for (const language of state.languages) {
      for (const option of Object.values(language.data?.answerOptions ?? {})) {
        if (option?.image?.fileId) fileIds.add(option.image.fileId)
      }
    }
    return fileIds
  }

  private async syncFileReferences({
    versionId,
    newState,
    oldState,
    context,
  }: {
    versionId: string
    newState: SurveyState
    oldState: SurveyState | null
    context: DataSourceContext
  }): Promise<void> {
    if (!this.getRepo<RepoFile>('file')) return
    const repoFile = this.getRepo<RepoFile>('file')
    const newIds = this.collectStateFileIds(newState)
    const oldIds = oldState
      ? this.collectStateFileIds(oldState)
      : new Set<string>()

    for (const fileId of newIds) {
      if (oldIds.has(fileId)) continue
      try {
        await FileReference.addFileReference(
          repoFile,
          fileId,
          'surveyVersion',
          versionId,
          context,
        )
      } catch (error) {
        this.logger.warn(
          `Failed to add version file reference for ${fileId}: ${error.message}`,
        )
      }
    }
    for (const fileId of oldIds) {
      if (newIds.has(fileId)) continue
      try {
        await FileReference.removeFileReference(
          repoFile,
          fileId,
          'surveyVersion',
          versionId,
          context,
        )
      } catch (error) {
        this.logger.warn(
          `Failed to remove version file reference for ${fileId}: ${error.message}`,
        )
      }
    }
  }

  /**
   * Scheduled task: close stale edit sessions and thin old unpinned edit
   * session versions while keeping pinned versions and referenced files.
   */
  async pruneVersions(
    options: {
      idleMs?: number
      thinAfterDays?: number
      retentionDays?: number
    } = {},
  ): Promise<{
    closed: number
    deleted: number
    projectsProcessed: number
  }> {
    const idleMs = options.idleMs ?? EDIT_SESSION_IDLE_MS
    const thinAfterDays =
      options.thinAfterDays ?? SURVEY_VERSION_THIN_AFTER_DAYS
    const retentionDays = options.retentionDays ?? SURVEY_VERSION_RETENTION_DAYS

    const projects = isSelfHosted()
      ? [{ _id: DEFAULT_PROJECT_ID }]
      : ((await this.getRepo('project').find({})) as { _id: string }[])

    let closed = 0
    let deleted = 0
    for (const project of projects) {
      const context = contextForProject(project._id)
      const result = await this.pruneProject({
        context,
        idleMs,
        thinAfterDays,
        retentionDays,
      })
      closed += result.closed
      deleted += result.deleted
    }
    return { closed, deleted, projectsProcessed: projects.length }
  }

  private async pruneProject({
    context,
    idleMs,
    thinAfterDays,
    retentionDays,
  }: {
    context: DataSourceContext
    idleMs: number
    thinAfterDays: number
    retentionDays: number
  }): Promise<{ closed: number; deleted: number }> {
    const repoVersion = this.versions()
    const now = new Date()
    const versions = await repoVersion.find(
      {},
      { context, sort: { createdAt: -1 } },
    )
    let closed = 0
    let deleted = 0
    const removedNetZero = new Set<string>()

    for (const version of versions) {
      if (
        version.kind === 'editSession' &&
        version.closedAt === null &&
        now.getTime() - version.updatedAt.getTime() > idleMs
      ) {
        const removed = await this.closeEditSession(
          version,
          version.updatedAt,
          context,
        )
        closed++
        if (removed) {
          removedNetZero.add(version._id)
          deleted++
        }
      }
    }

    const remainingVersions = versions.filter(
      (version) => !removedNetZero.has(version._id),
    )
    const bySurvey = new Map<string, SurveyVersion[]>()
    for (const version of remainingVersions) {
      const list = bySurvey.get(version.surveyId) ?? []
      list.push(version)
      bySurvey.set(version.surveyId, list)
    }

    for (const surveyVersions of bySurvey.values()) {
      const ordered = [...surveyVersions].sort(
        (a, b) => b.createdAt.getTime() - a.createdAt.getTime(),
      )
      const latestEditSession = ordered.find(
        (version) => version.kind === 'editSession',
      )
      const keepDayKeys = new Set<string>()
      for (const version of ordered) {
        if (version.kind !== 'editSession') continue
        const ageDays =
          (now.getTime() - version.createdAt.getTime()) / (24 * 60 * 60 * 1000)
        const dayKey = version.createdAt.toISOString().slice(0, 10)
        if (ageDays <= thinAfterDays) continue
        if (ageDays <= retentionDays && !keepDayKeys.has(dayKey)) {
          keepDayKeys.add(dayKey)
          continue
        }
        if (
          version._id === latestEditSession?._id &&
          !ordered.some((candidate) => isSurveyVersionPinned(candidate))
        ) {
          continue
        }
        await this.deleteVersionRecord(version, context)
        deleted++
      }
    }

    return { closed, deleted }
  }
}

export default ServiceSurveyVersion

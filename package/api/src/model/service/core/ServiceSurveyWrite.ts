import {
  Service,
  ServerErrorBadRequest,
  ServerErrorNotFound,
} from '@datacapy/server'
import { DataSourceContext } from '@datacapy/om'
import { genUniqueId } from '@datacapy/id'
import {
  Patch,
  PatchApplierSurvey,
  SURVEY_PARTICIPANT_SYSTEM_ATTRIBUTE_NAMES,
  SettingSurvey,
  Survey,
  SurveyCompare,
  SurveyValidation,
  SurveyVersion,
  SurveyVersionProvenance,
  SurveyWriteCapability,
  SurveyWriteOperation,
  SurveyWriteRequest,
} from 'veysur-common'

import { contextForProject, parsePaginationParams } from 'common'
import { RepoSurvey, RepoSurveyVersion, RepoSurveyWriteRequest } from 'model'
import {
  loadSettingSurvey,
  loadSurveyState,
  stateToComparableSurvey,
  SurveyState,
} from 'model/common'
import { AclConditions, AclContext } from 'model/entity/AclContext'
import { ServiceSurvey } from './ServiceSurvey/ServiceSurvey'
import { ServicePublication } from './ServiceSurveyPublication'
import { ServiceSurveyVersion } from './ServiceSurveyVersion'
import type { tagsEndpoint as e } from '@datacapy/server'

const MAX_OPERATIONS_PER_REQUEST = 50
const MAX_TOUCHED_ENTITIES = 200
const BULK_PATCH_THRESHOLD = 20
const MAX_PENDING_REQUESTS = 500

type RawOperation = {
  type?: string
  patches?: Patch[]
  options?: Record<string, unknown>
  versionId?: string
}

const CAPABILITY_FOR_OPERATION: Record<
  SurveyWriteOperation['type'],
  SurveyWriteCapability
> = {
  'survey.patch': 'draftContent',
  'survey.publish': 'publish',
  'survey.delete': 'delete',
  'survey.restore': 'draftContent',
}

const HIGH_RISK_CAPABILITIES: ReadonlySet<SurveyWriteCapability> = new Set([
  'publish',
  'bulk',
  'import',
  'delete',
  'outbound',
])

function isPatchOperation(
  operation: SurveyWriteOperation,
): operation is { type: 'survey.patch'; patches: Patch[] } {
  return operation.type === 'survey.patch'
}

/** @endpoints surveyWrite */
export class ServiceSurveyWrite extends Service {
  constructor() {
    super({ name: 'surveyWrite' })
  }

  private requests() {
    return this.getRepo<RepoSurveyWriteRequest>('surveyWriteRequest')
  }

  private async findLatestVersion(
    surveyId: string,
    context: DataSourceContext,
  ): Promise<SurveyVersion | null> {
    const versionService =
      this.getService<ServiceSurveyVersion>('surveyVersion')
    if (
      versionService &&
      typeof versionService.findLatestVersion === 'function'
    ) {
      return versionService.findLatestVersion(surveyId, context)
    }
    const repo = this.getRepo<RepoSurveyVersion>('surveyVersion')
    const open = await repo.findOne(
      { surveyId, kind: 'editSession', closedAt: null },
      { context, sort: { updatedAt: -1 } },
    )
    if (open) return open
    return repo.findOne({ surveyId }, { context, sort: { createdAt: -1 } })
  }

  private capabilitiesFor(
    operation: SurveyWriteOperation,
  ): SurveyWriteCapability[] {
    const capability = CAPABILITY_FOR_OPERATION[operation.type]
    return operation.type === 'survey.patch' &&
      operation.patches.length > BULK_PATCH_THRESHOLD
      ? [capability, 'bulk']
      : [capability]
  }

  private isDestructive(operation: SurveyWriteOperation): boolean {
    if (
      operation.type === 'survey.delete' ||
      operation.type === 'survey.restore'
    ) {
      return true
    }
    if (operation.type !== 'survey.patch') return false
    return operation.patches.some((patch) => patch.action === 'delete')
  }

  private collectPatches(operations: SurveyWriteOperation[]): {
    patches: Patch[]
    patchOperations: number
  } {
    const patches: Patch[] = []
    let patchOperations = 0
    for (const operation of operations) {
      if (!isPatchOperation(operation)) continue
      patchOperations++
      patches.push(...operation.patches)
    }
    return { patches, patchOperations }
  }

  private normalizeOperations(input: unknown): SurveyWriteOperation[] {
    if (!Array.isArray(input)) return input as SurveyWriteOperation[]
    const raw = input as RawOperation[]
    if (
      raw.length > 0 &&
      raw.every(
        (operation) =>
          operation &&
          typeof operation.type === 'string' &&
          typeof (operation as { action?: unknown }).action === 'string' &&
          !('patches' in operation),
      )
    ) {
      return [{ type: 'survey.patch', patches: raw as unknown as Patch[] }]
    }
    return raw.map((operation) => {
      if (!operation || typeof operation !== 'object') {
        return operation as unknown as SurveyWriteOperation
      }
      switch (operation.type) {
        case 'patch':
        case 'patches':
          return {
            type: 'survey.patch',
            patches: (operation.patches ?? []) as Patch[],
          }
        case 'publish':
          return { type: 'survey.publish', options: operation.options }
        case 'delete':
          return { type: 'survey.delete' }
        case 'restore':
          return {
            type: 'survey.restore',
            versionId: operation.versionId ?? '',
          }
        default:
          return operation as unknown as SurveyWriteOperation
      }
    })
  }

  private validateOperationShapes(operations: SurveyWriteOperation[]): void {
    if (!Array.isArray(operations) || operations.length === 0) {
      throw new ServerErrorBadRequest('At least one operation is required')
    }
    if (operations.length > MAX_OPERATIONS_PER_REQUEST) {
      throw new ServerErrorBadRequest(
        `Too many operations (${operations.length}, max ${MAX_OPERATIONS_PER_REQUEST})`,
      )
    }
    const nonPatch = operations.filter(
      (operation) => !isPatchOperation(operation),
    )
    if (nonPatch.length > 0 && operations.length > 1) {
      throw new ServerErrorBadRequest(
        'Publish, delete and restore operations must be requested alone',
      )
    }
    for (const operation of operations) {
      if (operation.type === 'survey.patch') {
        if (!Array.isArray(operation.patches)) {
          throw new ServerErrorBadRequest(
            'survey.patch requires a patches array',
          )
        }
      } else if (operation.type === 'survey.restore') {
        if (!operation.versionId || typeof operation.versionId !== 'string') {
          throw new ServerErrorBadRequest('survey.restore requires versionId')
        }
      } else if (
        operation.type !== 'survey.publish' &&
        operation.type !== 'survey.delete'
      ) {
        throw new ServerErrorBadRequest(
          `Unsupported write operation: ${(operation as { type?: string }).type}`,
        )
      }
    }
  }

  private validateCapabilities(
    operations: SurveyWriteOperation[],
    capabilities: SurveyWriteCapability[],
  ): void {
    const enabled = new Set<SurveyWriteCapability>([
      'draftContent',
      ...(capabilities ?? []),
    ])
    for (const operation of operations) {
      for (const capability of this.capabilitiesFor(operation)) {
        if (!enabled.has(capability)) {
          throw new ServerErrorBadRequest(
            `Capability '${capability}' is not enabled for this write request`,
          )
        }
      }
    }
  }

  private unknownEntityError(id: unknown, kind: string): ServerErrorBadRequest {
    return new ServerErrorBadRequest({
      message: `Unknown ${kind} id in patch`,
      id: id ?? null,
    })
  }

  private validatePatchTargets(
    patches: Patch[],
    survey: Survey,
    surveyId: string,
  ): Set<string> {
    const touched = new Set<string>()
    const sectionIds = new Set(Array.from(survey.sections).map((s) => s._id))
    const elementIds = new Set(
      Array.from(survey.elements).map((element) => element._id),
    )
    const subquestionIds = new Set<string>()
    const answerOptionIds = new Set<string>()
    for (const question of survey.elements.questionList()) {
      for (const sq of question.subquestions ?? []) subquestionIds.add(sq._id)
      for (const ao of question.answerOptions ?? []) answerOptionIds.add(ao._id)
    }

    const requireId = (id: unknown): string => {
      if (typeof id !== 'string' || id.length === 0) {
        throw new ServerErrorBadRequest('Patch requires a string id')
      }
      return id
    }

    for (const patch of patches) {
      if (patch.type === 'survey') {
        const id = requireId(patch.id)
        if (id !== surveyId) {
          throw new ServerErrorBadRequest('Survey patch id must match surveyId')
        }
        touched.add(id)
      } else if (patch.type === 'section') {
        if (patch.action === 'create') {
          const data = patch.data ?? {}
          if (typeof data.code !== 'string' || !data.code) {
            throw new ServerErrorBadRequest('Section create requires a code')
          }
          touched.add(requireId(patch.id))
        } else {
          const id = requireId(patch.id)
          if (!sectionIds.has(id)) {
            throw this.unknownEntityError(id, 'section')
          }
          touched.add(id)
        }
      } else if (patch.type === 'element' || patch.type === 'content') {
        if (patch.action === 'create') {
          const data = patch.data ?? {}
          if (
            typeof data.sectionId !== 'string' ||
            !sectionIds.has(data.sectionId)
          ) {
            throw this.unknownEntityError(data.sectionId, 'section')
          }
          touched.add(requireId(patch.id))
        } else {
          const id = requireId(patch.id)
          if (!elementIds.has(id)) {
            throw this.unknownEntityError(id, 'element')
          }
          touched.add(id)
        }
      } else if (patch.type === 'answerOption') {
        const id = requireId(patch.id)
        if (!answerOptionIds.has(id)) {
          throw this.unknownEntityError(id, 'answerOption')
        }
        touched.add(id)
      } else if (patch.type === 'subquestion') {
        const id = requireId(patch.id)
        if (!subquestionIds.has(id)) {
          throw this.unknownEntityError(id, 'subquestion')
        }
        touched.add(id)
      } else {
        throw new ServerErrorBadRequest(`Unsupported patch type: ${patch.type}`)
      }
      if (touched.size > MAX_TOUCHED_ENTITIES) {
        throw new ServerErrorBadRequest(
          `Too many touched entities in one request (max ${MAX_TOUCHED_ENTITIES})`,
        )
      }
    }
    return touched
  }

  private async loadState(
    surveyId: string,
    context: DataSourceContext,
  ): Promise<{ state: SurveyState; settingSurvey: SettingSurvey }> {
    const state = await loadSurveyState(this, surveyId, context)
    const settingSurvey = await loadSettingSurvey(this, context)
    return { state, settingSurvey }
  }

  private async buildPreview(
    surveyId: string,
    operations: SurveyWriteOperation[],
    context: DataSourceContext,
  ): Promise<{
    preview: Record<string, unknown>
    requiresConfirmation: boolean
    touchedEntities: number
  }> {
    const { state, settingSurvey } = await this.loadState(surveyId, context)
    const { patches } = this.collectPatches(operations)
    const singleOperation = operations.length === 1 ? operations[0] : null
    const destructive = operations.some((operation) =>
      this.isDestructive(operation),
    )
    let bulk = operations.some(
      (operation) =>
        isPatchOperation(operation) &&
        operation.patches.length > BULK_PATCH_THRESHOLD,
    )

    if (operations.every(isPatchOperation)) {
      // Build a preview of the structural diff and validate publish-prep state.
      const currentComparable = stateToComparableSurvey(state, settingSurvey)
      const draftSurvey = stateToComparableSurvey(state, settingSurvey, {
        publishPrep: false,
      }).survey
      const touched = this.validatePatchTargets(patches, draftSurvey, surveyId)
      const touchedEntities = touched.size
      if (patches.length > BULK_PATCH_THRESHOLD) bulk = true

      const nextSurvey = PatchApplierSurvey.applyPatches(
        patches,
        new Survey(JSON.parse(JSON.stringify(draftSurvey))),
      )
      const participantVariables = new Set<string>([
        ...SURVEY_PARTICIPANT_SYSTEM_ATTRIBUTE_NAMES,
        ...(state.participantAttribute?.attributes.map((a) => a.name) ?? []),
      ])
      const validation = await new SurveyValidation().validate(
        nextSurvey.publishPrep(settingSurvey),
        settingSurvey,
        participantVariables,
      )
      if (!validation.isValid) {
        throw new ServerErrorBadRequest({
          message: 'Survey validation failed for automated write',
          errors: validation.errors,
        })
      }
      const comparison = new SurveyCompare().compare(
        currentComparable.survey,
        nextSurvey.publishPrep(settingSurvey),
        currentComparable.participantAttributes,
        currentComparable.participantAttributes,
        currentComparable.participantAttributeLanguages,
        currentComparable.participantAttributeLanguages,
      )
      return {
        preview: {
          operationTypes: operations.map((operation) => operation.type),
          patchCount: patches.length,
          touchedEntities,
          comparison,
        },
        requiresConfirmation: destructive || bulk,
        touchedEntities,
      }
    }

    if (singleOperation?.type === 'survey.restore') {
      const versionRepo = this.getRepo<RepoSurveyVersion>('surveyVersion')
      const version = await versionRepo.findOne(
        { _id: singleOperation.versionId, surveyId },
        { context },
      )
      if (!version) throw new ServerErrorNotFound('Survey version not found')
      return {
        preview: {
          operationTypes: [singleOperation.type],
          versionId: singleOperation.versionId,
          contentHash: version.contentHash,
        },
        requiresConfirmation: true,
        touchedEntities: 1,
      }
    }

    return {
      preview: {
        operationTypes: operations.map((operation) => operation.type),
      },
      requiresConfirmation: destructive || bulk,
      touchedEntities: 1,
    }
  }

  /**
   * Propose or apply a typed automated write request.
   * @route post /:surveyId/propose
   * @acl projectAdmin
   */
  async propose({
    surveyId,
    projectId,
    baseVersionId = undefined,
    idempotencyKey,
    operations,
    capabilities = [],
    autoApply = false,
    confirmed = false,
    provenance = null,
    aclContext,
    aclConditions: _aclConditions,
  }: {
    surveyId: string & e.Param
    projectId: string & e.Header<'X-Project-Id'>
    baseVersionId?: string & e.Body
    idempotencyKey: string & e.Body
    operations: SurveyWriteOperation[] & e.Body
    capabilities?: SurveyWriteCapability[] & e.Body
    autoApply?: boolean & e.Body
    confirmed?: boolean & e.Body
    provenance?: (SurveyVersionProvenance | null) & e.Body
    aclContext: AclContext & e.AclContext
    aclConditions?: AclConditions & e.AclConditions
  }) {
    const context = contextForProject(projectId)
    if (!idempotencyKey || idempotencyKey.length > 128) {
      throw new ServerErrorBadRequest('idempotencyKey is required')
    }

    const existing = await this.requests().findOne(
      { surveyId, idempotencyKey },
      { context },
    )
    if (existing) {
      return this.responseFor(existing, true)
    }

    const normalizedOperations = this.normalizeOperations(operations)
    this.validateOperationShapes(normalizedOperations)
    this.validateCapabilities(normalizedOperations, capabilities)

    const latest = await this.findLatestVersion(surveyId, context)
    if (latest) {
      if (!baseVersionId || baseVersionId !== latest._id) {
        throw new ServerErrorBadRequest({
          message: 'Base version is stale',
          baseVersionId: baseVersionId ?? null,
          currentVersionId: latest._id,
        })
      }
    } else if (baseVersionId) {
      throw new ServerErrorBadRequest({
        message: 'Base version not found',
        baseVersionId,
      })
    }

    const pendingCount = await this.requests().count(
      { surveyId, status: 'proposed' },
      { context },
    )
    if (pendingCount >= MAX_PENDING_REQUESTS) {
      throw new ServerErrorBadRequest('Too many pending write requests')
    }

    const { preview, requiresConfirmation } = await this.buildPreview(
      surveyId,
      normalizedOperations,
      context,
    )
    const requiresHighRiskConfirmation =
      requiresConfirmation ||
      normalizedOperations.some((operation) =>
        this.capabilitiesFor(operation).some((capability) =>
          HIGH_RISK_CAPABILITIES.has(capability),
        ),
      )

    const request = new SurveyWriteRequest({
      _id: genUniqueId(),
      surveyId,
      requestedById: aclContext.jwt._id,
      idempotencyKey,
      baseVersionId: baseVersionId ?? null,
      resultVersionId: null,
      status: 'proposed',
      operations: normalizedOperations,
      capabilities,
      requiresConfirmation: requiresHighRiskConfirmation,
      confirmedAt: confirmed ? new Date() : null,
      preview,
      provenance: provenance
        ? {
            source: provenance.source,
            provider: provenance.provider ?? null,
            model: provenance.model ?? null,
            correlationId: provenance.correlationId ?? null,
          }
        : null,
      error: null,
      createdAt: new Date(),
      updatedAt: new Date(),
      appliedAt: null,
    })
    await this.requests().insertOne(request, { context })

    await this.audit('surveyWrite.proposed', request, projectId, aclContext)

    const canAutoApply =
      autoApply &&
      !requiresHighRiskConfirmation &&
      normalizedOperations.every(
        (operation) =>
          operation.type === 'survey.patch' &&
          !this.isDestructive(operation) &&
          this.capabilitiesFor(operation).every(
            (capability) => !HIGH_RISK_CAPABILITIES.has(capability),
          ),
      )
    if (canAutoApply) {
      const applied = await this.applyRequest({
        request,
        projectId,
        aclContext,
        context,
        confirmed: true,
      })
      return this.responseFor(applied, false)
    }

    return this.responseFor(request, false)
  }

  /**
   * Accept and apply a proposed write request.
   * @route post /:surveyId/accept/:requestId
   * @acl projectAdmin
   */
  async accept({
    surveyId,
    requestId,
    projectId,
    confirmed = false,
    confirm = false,
    aclContext,
    aclConditions: _aclConditions,
  }: {
    surveyId: string & e.Param
    requestId: string & e.Param
    projectId: string & e.Header<'X-Project-Id'>
    confirmed?: boolean & e.Body
    confirm?: boolean & e.Body
    aclContext: AclContext & e.AclContext
    aclConditions?: AclConditions & e.AclConditions
  }) {
    const context = contextForProject(projectId)
    const request = await this.requests().findOne(
      { _id: requestId, surveyId },
      { context },
    )
    if (!request) throw new ServerErrorNotFound('Write request not found')
    if (request.status === 'applied') return this.responseFor(request, true)
    if (request.status === 'rejected' || request.status === 'failed') {
      throw new ServerErrorBadRequest('Write request cannot be applied')
    }
    const isConfirmed = confirmed || confirm
    if (request.requiresConfirmation && !isConfirmed) {
      throw new ServerErrorBadRequest(
        'Confirmation is required before this write can be applied',
      )
    }
    const applied = await this.applyRequest({
      request,
      projectId,
      aclContext,
      context,
      confirmed: isConfirmed,
    })
    return this.responseFor(applied, false)
  }

  private async applyRequest({
    request,
    projectId,
    aclContext,
    context,
    confirmed,
  }: {
    request: SurveyWriteRequest
    projectId: string
    aclContext: AclContext
    context: DataSourceContext
    confirmed: boolean
  }): Promise<SurveyWriteRequest> {
    const repo = this.requests()
    const latest = await this.findLatestVersion(request.surveyId, context)
    if (request.baseVersionId && latest?._id !== request.baseVersionId) {
      await repo.updateOne(
        { _id: request._id },
        {
          $set: {
            status: 'failed',
            error: 'Base version is stale',
            updatedAt: new Date(),
          },
        },
        { context },
      )
      throw new ServerErrorBadRequest({
        message: 'Base version is stale',
        baseVersionId: request.baseVersionId,
        currentVersionId: latest?._id ?? null,
      })
    }

    if (confirmed) {
      await repo.updateOne(
        { _id: request._id },
        {
          $set: { confirmedAt: new Date(), updatedAt: new Date() },
        },
        { context },
      )
      await this.audit('surveyWrite.confirmed', request, projectId, aclContext)
    }

    const operations = request.operations
    let resultVersionId: string | null = null

    if (operations.every(isPatchOperation)) {
      const { patches } = this.collectPatches(operations)
      const repoSurvey = this.getRepo<RepoSurvey>('survey')
      await repoSurvey.transaction(context, async (txContext) => {
        const surveyService = this.getService<ServiceSurvey>('survey')
        await surveyService.patchInContext({
          surveyId: request.surveyId,
          projectId,
          patches,
          aclContext,
          context: txContext,
          skipVersionCapture: true,
        })
        const versionService =
          this.getService<ServiceSurveyVersion>('surveyVersion')
        const version = await versionService.captureVersionInTransaction({
          surveyId: request.surveyId,
          projectId,
          context: txContext,
          aclContext,
          kind: 'agentTurn',
          provenance: {
            ...(request.provenance ?? { source: 'automation' }),
            correlationId: request.provenance?.correlationId ?? request._id,
          },
          closeOpenEditSessions: true,
          publishSnapshotId: null,
        })
        resultVersionId = version._id
      })
    } else {
      const operation = operations[0]
      if (operation.type === 'survey.publish') {
        const publicationService =
          this.getService<ServicePublication>('surveyPublication')
        await publicationService.publish({
          surveyId: request.surveyId,
          projectId,
          aclContext,
          label: operation.options?.label as string | undefined,
          notes: operation.options?.notes as string | undefined,
          forceNewSnapshot: Boolean(operation.options?.forceNewSnapshot),
        })
        const latestAfter = await this.findLatestVersion(
          request.surveyId,
          context,
        )
        resultVersionId = latestAfter?._id ?? null
      } else if (operation.type === 'survey.delete') {
        const surveyService = this.getService<ServiceSurvey>('survey')
        await surveyService.delete({
          surveyId: request.surveyId,
          projectId,
          aclContext,
        })
      } else if (operation.type === 'survey.restore') {
        const versionService =
          this.getService<ServiceSurveyVersion>('surveyVersion')
        const restored = await versionService.restore({
          surveyId: request.surveyId,
          versionId: operation.versionId,
          projectId,
          aclContext,
        })
        resultVersionId = restored.version._id
      }
    }

    const appliedAt = new Date()
    await repo.updateOne(
      { _id: request._id },
      {
        $set: {
          status: 'applied',
          resultVersionId,
          appliedAt,
          updatedAt: appliedAt,
        },
      },
      { context },
    )
    const updated = await repo.findOne({ _id: request._id }, { context })
    await this.audit('surveyWrite.applied', updated, projectId, aclContext)
    return updated
  }

  /**
   * Restore the version that preceded the last applied automated write.
   * @route post /:surveyId/undo-last-automated
   * @acl projectAdmin
   */
  async undoLastAutomatedWrite({
    surveyId,
    projectId,
    aclContext,
    aclConditions: _aclConditions,
  }: {
    surveyId: string & e.Param
    projectId: string & e.Header<'X-Project-Id'>
    aclContext: AclContext & e.AclContext
    aclConditions?: AclConditions & e.AclConditions
  }) {
    const context = contextForProject(projectId)
    const request = await this.requests().findOne(
      {
        surveyId,
        status: 'applied',
        baseVersionId: { $ne: null },
        resultVersionId: { $ne: null },
      },
      { context, sort: { appliedAt: -1, createdAt: -1 } },
    )
    if (!request?.baseVersionId) {
      throw new ServerErrorNotFound('No automated write to undo')
    }
    const versionService =
      this.getService<ServiceSurveyVersion>('surveyVersion')
    const restored = await versionService.restore({
      surveyId,
      versionId: request.baseVersionId,
      projectId,
      aclContext,
    })
    await this.audit('surveyWrite.undone', request, projectId, aclContext)
    return {
      request,
      restoredFromVersionId: request.baseVersionId,
      version: restored.version,
    }
  }

  /**
   * Get a write request by id.
   * @route get /:surveyId/request/:requestId
   * @acl projectAdmin
   */
  async get({
    surveyId,
    requestId,
    projectId,
    aclConditions: _aclConditions,
  }: {
    surveyId: string & e.Param
    requestId: string & e.Param
    projectId: string & e.Header<'X-Project-Id'>
    aclConditions?: AclConditions & e.AclConditions
  }) {
    const context = contextForProject(projectId)
    const request = await this.requests().findOne(
      { _id: requestId, surveyId },
      { context },
    )
    if (!request) throw new ServerErrorNotFound('Write request not found')
    return { request }
  }

  /**
   * List write requests for a survey.
   * @route get /:surveyId/list
   * @acl projectAdmin
   */
  async getAll({
    surveyId,
    projectId,
    page,
    perPage = 20,
    aclConditions: _aclConditions,
  }: {
    surveyId: string & e.Param
    projectId: string & e.Header<'X-Project-Id'>
    page?: number & e.Query & e.Default<1>
    perPage?: number & e.Query & e.Default<20>
    aclConditions?: AclConditions & e.AclConditions
  }) {
    const context = contextForProject(projectId)
    const pagination = parsePaginationParams(page, perPage, { perPage: 20 })
    const count = await this.requests().count({ surveyId }, { context })
    const requests = await this.requests().find(
      { surveyId },
      {
        context,
        limit: pagination.perPage,
        skip: (pagination.page - 1) * pagination.perPage,
        sort: { createdAt: -1 },
      },
    )
    return { requests, requestCount: count }
  }

  private responseFor(request: SurveyWriteRequest, idempotent: boolean) {
    return {
      request,
      status: request.status,
      preview: request.preview,
      resultVersionId: request.resultVersionId,
      idempotent,
    }
  }

  private async audit(
    action: string,
    request: SurveyWriteRequest,
    projectId: string,
    aclContext: AclContext,
  ): Promise<void> {
    try {
      await this.modelManager.services.eventLog.log({
        projectId,
        action,
        userId: aclContext.jwt?._id,
        metadata: {
          surveyId: request.surveyId,
          requestId: request._id,
          baseVersionId: request.baseVersionId,
          resultVersionId: request.resultVersionId,
          provider: request.provenance?.provider ?? null,
          model: request.provenance?.model ?? null,
        },
      })
    } catch (error) {
      this.logger.warn(
        `Failed to log ${action} for write request ${request._id}: ${error.message}`,
      )
    }
  }
}

export default ServiceSurveyWrite

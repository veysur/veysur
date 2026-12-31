import type { SurveyVersionKind } from '../constructor/SurveyVersion'

/** Kinds that retention always keeps, regardless of the manual pin flag. */
export const PINNED_SURVEY_VERSION_KINDS: ReadonlySet<SurveyVersionKind> =
  new Set(['agentTurn', 'publish', 'import', 'restore', 'manual'])

export const SURVEY_VERSION_THIN_AFTER_DAYS = 7
export const SURVEY_VERSION_RETENTION_DAYS = 30

export type SurveyVersionPinnedReason = 'kind' | 'manual' | null

export interface SurveyVersionRetentionWindows {
  thinAfterDays: number
  retentionDays: number
}

export const DEFAULT_SURVEY_VERSION_RETENTION: SurveyVersionRetentionWindows = {
  thinAfterDays: SURVEY_VERSION_THIN_AFTER_DAYS,
  retentionDays: SURVEY_VERSION_RETENTION_DAYS,
}

export interface SurveyVersionRetentionFields {
  kind: SurveyVersionKind | string
  pinned?: boolean | null
}

/** Why a version is kept, or null when it can be thinned by retention. */
export function surveyVersionPinnedReason(
  version: SurveyVersionRetentionFields,
): SurveyVersionPinnedReason {
  if (PINNED_SURVEY_VERSION_KINDS.has(version.kind as SurveyVersionKind)) {
    return 'kind'
  }
  if (version.pinned) return 'manual'
  return null
}

export function isSurveyVersionPinned(
  version: SurveyVersionRetentionFields,
): boolean {
  return surveyVersionPinnedReason(version) !== null
}

export type SurveyVersionRetentionState = 'pinned' | 'kept' | 'thinning'

export interface SurveyVersionRetentionStatus {
  state: SurveyVersionRetentionState
  pinnedReason: SurveyVersionPinnedReason
  /** Earliest time retention may thin this version; null when pinned. */
  thinAfterAt: Date | null
  /** Time retention deletes this version; null when pinned. */
  retainedUntil: Date | null
}

/**
 * Effective retention state for one version. Mirrors the server pruning
 * thresholds without duplicating the per-day keep-one logic: unpinned edit
 * sessions are kept until the thinning window and removed after the retention
 * window.
 */
export function surveyVersionRetentionStatus(
  version: SurveyVersionRetentionFields & { createdAt: Date | string },
  windows: SurveyVersionRetentionWindows = DEFAULT_SURVEY_VERSION_RETENTION,
  now: Date = new Date(),
): SurveyVersionRetentionStatus {
  const pinnedReason = surveyVersionPinnedReason(version)
  if (pinnedReason) {
    return {
      state: 'pinned',
      pinnedReason,
      thinAfterAt: null,
      retainedUntil: null,
    }
  }

  const createdAt = new Date(version.createdAt)
  const thinAt = new Date(
    createdAt.getTime() + windows.thinAfterDays * 24 * 60 * 60 * 1000,
  )
  const retentionAt = new Date(
    createdAt.getTime() + windows.retentionDays * 24 * 60 * 60 * 1000,
  )
  return {
    state: now.getTime() < thinAt.getTime() ? 'kept' : 'thinning',
    pinnedReason,
    thinAfterAt: thinAt,
    retainedUntil: retentionAt,
  }
}

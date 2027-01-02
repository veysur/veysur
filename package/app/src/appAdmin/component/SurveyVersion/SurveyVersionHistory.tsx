import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Bot,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  Globe,
  History,
  Pencil,
  Pin,
  PinOff,
  RotateCcw,
  Save,
  Search,
  Upload,
} from 'lucide-react'
import momentTimezone from 'moment-timezone'
import { useInRouterContext, useSearchParams } from 'react-router-dom'
import {
  DEFAULT_SURVEY_VERSION_RETENTION,
  SurveyVersion,
  SurveyVersionKind,
  SurveyVersionPinnedReason,
  SurveyVersionRetentionWindows,
  isSurveyVersionPinned,
  surveyVersionPinnedReason,
  surveyVersionRetentionStatus,
  type SurveyComparisonResult,
} from 'veysur-common'

import { cn } from 'common/cn'
import { formatDateLong, formatDateTimeLong } from 'common'
import { useDisplayTimezone } from 'appAdmin/hook'
import { Alert, AlertDescription } from 'component/shadcn/alert'
import { Badge } from 'component/shadcn/badge'
import { Button } from 'component/shadcn/button'
import { Card, CardContent } from 'component/shadcn/card'
import { Input } from 'component/shadcn/input'
import { Label } from 'component/shadcn/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from 'component/shadcn/select'
import { Skeleton } from 'component/shadcn/skeleton'
import { Switch } from 'component/shadcn/switch'
import { Tabs, TabsContent, TabsList, TabsTrigger } from 'component/shadcn/tabs'
import { Textarea } from 'component/shadcn/textarea'
import { TimezoneNotice } from 'component/TimezoneNotice'

import { VersionPreview } from './VersionPreview'
import { presentSurveyDiff } from './diffPresentation'
import {
  useSurveyVersionCompareWithCurrent,
  useSurveyVersionList,
  useSurveyVersionRestore,
  useSurveyVersionUpdate,
} from './hook'
import type { SurveyVersionWithMeta } from './hook/useSurveyVersionList'

type Props = {
  surveyId?: string
}

type VersionFilters = {
  search: string
  kind: SurveyVersionKind | ''
  actorId: string
  pinnedOnly: boolean
}

type VersionDraft = {
  label: string
  notes: string
}

const KIND_META: Record<
  SurveyVersion['kind'],
  { label: string; icon: React.ComponentType<{ className?: string }> }
> = {
  editSession: { label: 'Editing session', icon: History },
  agentTurn: { label: 'Automated write', icon: Bot },
  publish: { label: 'Published', icon: Globe },
  import: { label: 'Imported', icon: Upload },
  restore: { label: 'Restored', icon: RotateCcw },
  manual: { label: 'Manual', icon: Pin },
}

const actorName = (version: SurveyVersion): string => {
  const name = [version.createdBy?.nameFirst, version.createdBy?.nameLast]
    .map((part) => part?.trim())
    .filter(Boolean)
    .join(' ')
  return name || 'Unknown user'
}

const versionLabel = (version: SurveyVersion): string =>
  version.label || KIND_META[version.kind].label

const relativeTime = (date: Date, timezone: string): string =>
  momentTimezone(date).tz(timezone).fromNow()

const dayKey = (date: Date, timezone: string): string =>
  momentTimezone(date).tz(timezone).format('YYYY-MM-DD')

const dayHeading = (date: Date, timezone: string, now: Date): string => {
  const key = dayKey(date, timezone)
  if (key === dayKey(now, timezone)) return 'Today'
  const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000)
  if (key === dayKey(yesterday, timezone)) return 'Yesterday'
  return formatDateLong(date, timezone)
}

const isVersionDirty = (
  version: SurveyVersion,
  draft: VersionDraft | undefined,
): boolean => {
  if (!draft) return false
  return (
    draft.label !== (version.label ?? '') ||
    draft.notes !== (version.notes ?? '')
  )
}

const DiffPanel: React.FC<{
  comparison: SurveyComparisonResult | null
  isLoading: boolean
  error?: string | null
  onRetry?: () => void
}> = ({ comparison, isLoading, error, onRetry }) => {
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>(
    {},
  )

  if (isLoading) {
    return (
      <div className="mt-2 space-y-2">
        <Skeleton className="h-4 w-48" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-3/4" />
      </div>
    )
  }

  if (error) {
    return (
      <Alert variant="destructive" className="mt-2">
        <AlertDescription className="space-y-2">
          <p>{error}</p>
          {onRetry && (
            <Button variant="outline" size="sm" onClick={() => onRetry()}>
              Retry
            </Button>
          )}
        </AlertDescription>
      </Alert>
    )
  }

  if (!comparison) {
    return (
      <p className="mt-1 text-xs text-muted-foreground">Diff unavailable.</p>
    )
  }

  const presentation = presentSurveyDiff(comparison)

  if (presentation.isEquivalent) {
    return (
      <p className="mt-1 text-xs text-muted-foreground">
        {presentation.summary}
      </p>
    )
  }

  return (
    <div className="mt-2 space-y-3">
      <p className="text-xs text-muted-foreground">{presentation.summary}</p>
      {presentation.groups.map((group) => {
        const expanded = expandedGroups[group.key] ?? false
        const visible = expanded ? group.changes : group.changes.slice(0, 5)
        const hiddenCount = group.changes.length - visible.length
        return (
          <div key={group.key} className="space-y-1">
            <div className="text-xs font-medium">
              {group.label} ({group.totalChanges})
            </div>
            <ul className="space-y-1 text-xs text-muted-foreground">
              {visible.map((change) => (
                <li key={change.id}>{change.text}</li>
              ))}
            </ul>
            {group.changes.length > 5 && (
              <Button
                variant="link"
                size="sm"
                onClick={() =>
                  setExpandedGroups((previous) => ({
                    ...previous,
                    [group.key]: !expanded,
                  }))
                }
              >
                {expanded
                  ? 'Show fewer changes'
                  : `Show all ${group.changes.length} changes`}
                {expanded ? (
                  <ChevronDown className="h-3 w-3" />
                ) : (
                  <ChevronRight className="h-3 w-3" />
                )}
              </Button>
            )}
            {hiddenCount > 0 && !expanded && (
              <span className="sr-only">{hiddenCount} more changes hidden</span>
            )}
          </div>
        )
      })}
    </div>
  )
}

const InlineRename: React.FC<{
  surveyId?: string
  version: SurveyVersion
  onDone: () => void
}> = ({ surveyId, version, onDone }) => {
  const [label, setLabel] = useState(version.label ?? '')
  const { updateVersion, isLoading, error, reset } = useSurveyVersionUpdate(
    surveyId,
    version._id,
  )
  const [localError, setLocalError] = useState<string | null>(null)

  const handleSave = async () => {
    setLocalError(null)
    reset?.()
    try {
      await updateVersion({ label: label.trim() || null })
      onDone()
    } catch (err) {
      setLocalError(
        err instanceof Error ? err.message : 'Could not rename version',
      )
    }
  }

  return (
    <div className="space-y-2 p-2">
      <Label htmlFor={`rename-${version._id}`} className="text-xs">
        Rename version
      </Label>
      <Input
        id={`rename-${version._id}`}
        value={label}
        onChange={(event) => setLabel(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault()
            void handleSave()
          }
          if (event.key === 'Escape') onDone()
        }}
        autoFocus
      />
      {(localError || error) && (
        <p className="text-xs text-destructive">{localError || error}</p>
      )}
      <div className="flex gap-2">
        <Button
          size="sm"
          onClick={() => void handleSave()}
          disabled={isLoading}
        >
          {isLoading ? 'Saving...' : 'Save label'}
        </Button>
        <Button size="sm" variant="outline" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </div>
  )
}

const PinControl: React.FC<{
  surveyId?: string
  version: SurveyVersionWithMeta
  size?: 'icon-sm' | 'icon'
}> = ({ surveyId, version, size = 'icon' }) => {
  const reason: SurveyVersionPinnedReason =
    version.pinnedReason ?? surveyVersionPinnedReason(version)
  const pinned = isSurveyVersionPinned(version)
  const { updateVersion, isLoading } = useSurveyVersionUpdate(
    surveyId,
    version._id,
  )

  if (reason === 'kind') {
    return (
      <Badge variant="outline" title="Pinned automatically by retention">
        <Pin className="mr-1 h-3 w-3" />
        Pinned
      </Badge>
    )
  }

  return (
    <Button
      variant="ghost"
      size={size}
      disabled={isLoading}
      tooltip={pinned ? 'Unpin version' : 'Pin version'}
      onClick={(event) => {
        event.stopPropagation()
        void updateVersion({ pinned: !pinned })
      }}
      aria-label={pinned ? 'Unpin version' : 'Pin version'}
    >
      {pinned ? <PinOff className="h-4 w-4" /> : <Pin className="h-4 w-4" />}
    </Button>
  )
}

const retentionText = (
  version: SurveyVersion,
  retention: SurveyVersionRetentionWindows | undefined,
  timezone: string,
): string | null => {
  if (isSurveyVersionPinned(version)) return null
  const status = surveyVersionRetentionStatus(
    version,
    retention ?? DEFAULT_SURVEY_VERSION_RETENTION,
  )
  if (!status.thinAfterAt) return null
  if (status.state === 'kept') {
    return `Kept until ${formatDateLong(status.thinAfterAt, timezone)}`
  }
  return `May be thinned after ${formatDateLong(status.thinAfterAt, timezone)}`
}

const VersionDetail: React.FC<{
  surveyId?: string
  version: SurveyVersionWithMeta
  allVersions: SurveyVersionWithMeta[]
  draft: VersionDraft
  isDirty: boolean
  hasOpenEditSession: boolean
  retention?: SurveyVersionRetentionWindows
  latestVersionId?: string
  onDraftChange: (draft: VersionDraft) => void
  onSaved: () => void
  onDiscard: () => void
  onSelectVersion: (versionId: string) => void
  onCurrentLoaded: (updatedAt: Date | string) => void
  onRestored: (result: {
    newVersionId?: string
    previousVersionId: string | null
  }) => void
}> = ({
  surveyId,
  version,
  allVersions,
  draft,
  isDirty,
  hasOpenEditSession,
  retention,
  latestVersionId,
  onDraftChange,
  onSaved,
  onDiscard,
  onSelectVersion,
  onCurrentLoaded,
  onRestored,
}) => {
  const [confirmingRestore, setConfirmingRestore] = useState(false)
  const [restoreError, setRestoreError] = useState<string | null>(null)
  const [savedMessage, setSavedMessage] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [tab, setTab] = useState('changes')
  const [pinError, setPinError] = useState<string | null>(null)
  const confirmRef = useRef<HTMLButtonElement | null>(null)
  const tz = useDisplayTimezone()

  const {
    comparison,
    current,
    isLoading: isLoadingComparison,
    error: comparisonError,
    refetch: refetchComparison,
  } = useSurveyVersionCompareWithCurrent(surveyId, version._id)
  const {
    updateVersion,
    isLoading: isSaving,
    error: updateError,
    reset: resetUpdate,
  } = useSurveyVersionUpdate(surveyId, version._id)
  const {
    restoreVersion,
    isLoading: isRestoring,
    error: restoreHookError,
    reset: resetRestore,
  } = useSurveyVersionRestore(surveyId, version._id)

  useEffect(() => {
    if (current?.updatedAt) onCurrentLoaded(current.updatedAt)
  }, [current?.updatedAt, onCurrentLoaded])

  useEffect(() => {
    if (confirmingRestore) confirmRef.current?.focus()
  }, [confirmingRestore])

  const meta = KIND_META[version.kind]
  const KindIcon = meta.icon
  const dirty = isDirty
  const pinnedReason =
    version.pinnedReason ?? surveyVersionPinnedReason(version)
  const pinned = isSurveyVersionPinned(version)
  const sourceVersion = version.sourceVersionId
    ? allVersions.find((candidate) => candidate._id === version.sourceVersionId)
    : undefined
  const updatedAt = new Date(version.updatedAt)
  const createdAt = new Date(version.createdAt)
  const wasEdited = updatedAt.getTime() !== createdAt.getTime()
  const retentionLabel = retentionText(version, retention, tz)
  const restoreImpact = comparison
    ? comparison.isEquivalent
      ? 'There are no differences between this version and the current draft.'
      : `${comparison.summary.totalChanges} change(s) will be discarded and the draft reset to this version (diff shown from this version to the current draft).`
    : 'Loading current differences...'

  const handleSave = async () => {
    setSavedMessage(false)
    setSaveError(null)
    resetUpdate?.()
    try {
      await updateVersion({
        label: draft.label.trim() || null,
        notes: draft.notes.trim() || null,
      })
      setSavedMessage(true)
      onSaved()
    } catch (err) {
      setSaveError(
        err instanceof Error ? err.message : 'Could not save label and notes',
      )
    }
  }

  const handlePinToggle = async () => {
    setPinError(null)
    try {
      await updateVersion({ pinned: !pinned })
    } catch (err) {
      setPinError(err instanceof Error ? err.message : 'Could not update pin')
    }
  }

  const handleRestore = async () => {
    setRestoreError(null)
    resetRestore?.()
    try {
      const result = await restoreVersion()
      setConfirmingRestore(false)
      onRestored({
        newVersionId: result?.version?._id,
        previousVersionId: result?.previousVersionId ?? latestVersionId ?? null,
      })
    } catch (err) {
      setRestoreError(
        err instanceof Error ? err.message : 'Could not restore this version',
      )
    }
  }

  return (
    <div className="space-y-4">
      <Card className="gap-0 py-4">
        <CardContent className="space-y-2 px-4">
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <Badge variant="outline">
              <KindIcon className="mr-1 h-3 w-3" />
              {meta.label}
            </Badge>
            <span>{actorName(version)}</span>
            <span className="flex items-center gap-1">
              <Clock className="h-3 w-3" />
              {formatDateTimeLong(version.createdAt, tz)}
            </span>
            {pinned && (
              <Badge variant="outline">
                <Pin className="mr-1 h-3 w-3" />
                Pinned
              </Badge>
            )}
            {!pinnedReason && (
              <Button
                variant="ghost"
                size="icon-sm"
                tooltip="Pin version"
                aria-label="Pin version"
                onClick={() => void handlePinToggle()}
              >
                <Pin className="h-4 w-4" />
              </Button>
            )}
            {pinnedReason === 'manual' && (
              <Button
                variant="ghost"
                size="icon-sm"
                tooltip="Unpin version"
                aria-label="Unpin version"
                onClick={() => void handlePinToggle()}
              >
                <PinOff className="h-4 w-4" />
              </Button>
            )}
            {pinnedReason === 'kind' && (
              <span>Kept automatically by retention</span>
            )}
          </div>
          {wasEdited && (
            <p className="text-xs text-muted-foreground">
              Last edited {formatDateTimeLong(version.updatedAt, tz)}
            </p>
          )}
          {version.provenance && (
            <p className="text-xs text-muted-foreground">
              Automated write:{' '}
              {[version.provenance.provider, version.provenance.model]
                .filter(Boolean)
                .join(' / ') || version.provenance.source}
            </p>
          )}
          {retentionLabel && (
            <p className="text-xs text-muted-foreground">{retentionLabel}</p>
          )}
          {pinError && <p className="text-xs text-destructive">{pinError}</p>}
          <div className="flex flex-wrap gap-3 text-xs">
            {version.sourceVersionId && (
              <button
                type="button"
                className="text-primary underline-offset-4 hover:underline"
                onClick={() => onSelectVersion(version.sourceVersionId!)}
              >
                Restored from{' '}
                {sourceVersion
                  ? versionLabel(sourceVersion)
                  : version.sourceVersionId}
              </button>
            )}
            {version.publishSnapshotId && surveyId && (
              <a
                className="text-primary underline-offset-4 hover:underline"
                href={`/survey/${surveyId}/snapshot/${version.publishSnapshotId}/edit`}
              >
                View publish snapshot
              </a>
            )}
          </div>
        </CardContent>
      </Card>

      <Card className="gap-0 py-0">
        <CardContent className="space-y-3 p-4">
          <div className="grid gap-2">
            <Label htmlFor={`version-label-${version._id}`}>Label</Label>
            <Input
              id={`version-label-${version._id}`}
              value={draft.label}
              onChange={(event) => {
                setSavedMessage(false)
                setSaveError(null)
                onDraftChange({ ...draft, label: event.target.value })
              }}
              placeholder="Name this version"
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor={`version-notes-${version._id}`}>Notes</Label>
            <Textarea
              id={`version-notes-${version._id}`}
              value={draft.notes}
              onChange={(event) => {
                setSavedMessage(false)
                setSaveError(null)
                onDraftChange({ ...draft, notes: event.target.value })
              }}
              placeholder="Optional notes"
            />
          </div>
          {dirty && (
            <p className="text-xs text-muted-foreground">Unsaved changes</p>
          )}
          {(saveError || updateError) && (
            <Alert variant="destructive">
              <AlertDescription>{saveError || updateError}</AlertDescription>
            </Alert>
          )}
          {savedMessage && (
            <Alert variant="success">
              <AlertDescription>Label and notes saved.</AlertDescription>
            </Alert>
          )}
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => void handleSave()}
              disabled={!dirty || isSaving}
            >
              <Save className="h-4 w-4" />
              {isSaving ? 'Saving...' : 'Save label and notes'}
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={onDiscard}
              disabled={!dirty || isSaving}
            >
              Cancel
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card className="gap-0 py-4">
        <CardContent className="space-y-3 px-4">
          <Tabs value={tab} onValueChange={setTab}>
            <TabsList>
              <TabsTrigger value="details">Details</TabsTrigger>
              <TabsTrigger value="changes">Changes</TabsTrigger>
              <TabsTrigger value="preview">Preview</TabsTrigger>
            </TabsList>
            <TabsContent value="details" className="space-y-2">
              <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
                <dt className="text-muted-foreground">Kind</dt>
                <dd>{meta.label}</dd>
                <dt className="text-muted-foreground">Actor</dt>
                <dd>{actorName(version)}</dd>
                <dt className="text-muted-foreground">Created</dt>
                <dd>{formatDateTimeLong(version.createdAt, tz)}</dd>
                {wasEdited && (
                  <>
                    <dt className="text-muted-foreground">Last edited</dt>
                    <dd>{formatDateTimeLong(version.updatedAt, tz)}</dd>
                  </>
                )}
                {retentionLabel && (
                  <>
                    <dt className="text-muted-foreground">Retention</dt>
                    <dd>{retentionLabel}</dd>
                  </>
                )}
                {pinnedReason && (
                  <>
                    <dt className="text-muted-foreground">Pinned</dt>
                    <dd>
                      {pinnedReason === 'kind'
                        ? 'Kept automatically by kind'
                        : 'Pinned manually'}
                    </dd>
                  </>
                )}
              </dl>
            </TabsContent>
            <TabsContent value="changes">
              <div className="space-y-1">
                <div className="text-sm font-medium">
                  Changes from this version to the current draft
                </div>
                <DiffPanel
                  comparison={comparison}
                  isLoading={isLoadingComparison}
                  error={comparisonError}
                  onRetry={refetchComparison}
                />
              </div>
            </TabsContent>
            <TabsContent value="preview">
              {tab === 'preview' && (
                <VersionPreview surveyId={surveyId} versionId={version._id} />
              )}
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>

      {confirmingRestore ? (
        <Card className="gap-0 border-destructive/50 py-0">
          <CardContent className="space-y-2 p-4">
            <p className="text-sm font-medium">Restore this version?</p>
            <p className="text-sm">{`Restoring replaces the current draft. ${restoreImpact}`}</p>
            {hasOpenEditSession && (
              <p className="text-xs text-muted-foreground">
                Restoring closes the current editing session.
              </p>
            )}
            {dirty && (
              <p className="text-xs text-muted-foreground">
                Unsaved label and notes changes will be discarded.
              </p>
            )}
            {(restoreError || restoreHookError) && (
              <Alert variant="destructive">
                <AlertDescription>
                  {restoreError || restoreHookError}
                </AlertDescription>
              </Alert>
            )}
            <div className="flex gap-2">
              <Button
                ref={confirmRef}
                variant="destructive"
                size="sm"
                onClick={() => void handleRestore()}
                disabled={isRestoring}
              >
                {isRestoring ? 'Restoring...' : 'Confirm restore'}
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setConfirmingRestore(false)}
              >
                Cancel restore
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : (
        <Button
          variant="outline"
          size="sm"
          onClick={() => setConfirmingRestore(true)}
        >
          <RotateCcw className="h-4 w-4" />
          Restore this version
        </Button>
      )}
    </div>
  )
}

const RestoreSuccessNotice: React.FC<{
  surveyId?: string
  previousVersionId: string | null
  onDismiss: () => void
  onRestored?: () => void
}> = ({ surveyId, previousVersionId, onDismiss, onRestored }) => {
  const [undone, setUndone] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const { restoreVersion, isLoading } = useSurveyVersionRestore(
    surveyId,
    previousVersionId ?? undefined,
  )

  if (!previousVersionId) {
    return (
      <Alert variant="success" className="mb-3">
        <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
          <span>
            Version restored. This restore created the first recorded version.
          </span>
          <Button variant="outline" size="sm" onClick={onDismiss}>
            Dismiss
          </Button>
        </AlertDescription>
      </Alert>
    )
  }

  if (undone) {
    return (
      <Alert variant="success" className="mb-3">
        <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
          <span>Restore undone.</span>
          <Button variant="outline" size="sm" onClick={onDismiss}>
            Dismiss
          </Button>
        </AlertDescription>
      </Alert>
    )
  }

  return (
    <Alert variant="success" className="mb-3">
      <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span>Version restored.</span>
          {error && <span className="text-destructive">{error}</span>}
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={isLoading}
            onClick={async () => {
              setError(null)
              try {
                await restoreVersion()
                setUndone(true)
                onRestored?.()
              } catch (err) {
                setError(
                  err instanceof Error ? err.message : 'Could not undo restore',
                )
              }
            }}
          >
            {isLoading ? 'Undoing...' : 'Undo restore'}
          </Button>
          <Button variant="outline" size="sm" onClick={onDismiss}>
            Dismiss
          </Button>
        </div>
      </AlertDescription>
    </Alert>
  )
}

const FilterBar: React.FC<{
  filters: VersionFilters
  actors: Array<{ _id: string; name: string }>
  searchInput: string
  onSearchInput: (value: string) => void
  onChange: (changes: Partial<VersionFilters>) => void
  onClear: () => void
}> = ({ filters, actors, searchInput, onSearchInput, onChange, onClear }) => {
  const hasFilters =
    Boolean(filters.search) ||
    Boolean(filters.kind) ||
    Boolean(filters.actorId) ||
    filters.pinnedOnly

  return (
    <Card className="gap-0 py-4">
      <CardContent className="flex flex-col gap-3 px-4 md:flex-row md:flex-wrap md:items-end">
        <div className="grid min-w-0 flex-1 gap-1">
          <Label htmlFor="version-search" className="text-xs">
            Search labels and notes
          </Label>
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              id="version-search"
              type="search"
              value={searchInput}
              onChange={(event) => onSearchInput(event.target.value)}
              placeholder="Search versions"
              className="[&_input]:pl-9"
            />
          </div>
        </div>
        <div className="grid gap-1 md:w-44">
          <Label htmlFor="version-kind-filter" className="text-xs">
            Kind
          </Label>
          <Select
            value={filters.kind || 'all'}
            onValueChange={(value) =>
              onChange({
                kind: value === 'all' ? '' : (value as SurveyVersionKind),
              })
            }
          >
            <SelectTrigger id="version-kind-filter">
              <SelectValue placeholder="All kinds" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All kinds</SelectItem>
              {Object.entries(KIND_META).map(([kind, meta]) => (
                <SelectItem key={kind} value={kind}>
                  {meta.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="grid gap-1 md:w-48">
          <Label htmlFor="version-actor-filter" className="text-xs">
            Actor
          </Label>
          <Select
            value={filters.actorId || 'all'}
            onValueChange={(value) =>
              onChange({ actorId: value === 'all' ? '' : value })
            }
          >
            <SelectTrigger id="version-actor-filter">
              <SelectValue placeholder="All actors" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All actors</SelectItem>
              {actors.map((actor) => (
                <SelectItem key={actor._id} value={actor._id}>
                  {actor.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex h-9 items-center gap-2">
          <Switch
            id="version-pinned-only"
            checked={filters.pinnedOnly}
            onCheckedChange={(checked) => onChange({ pinnedOnly: checked })}
          />
          <Label htmlFor="version-pinned-only" className="text-xs">
            Pinned only
          </Label>
        </div>
        {hasFilters && (
          <Button variant="outline" size="sm" onClick={onClear}>
            Clear filters
          </Button>
        )}
      </CardContent>
    </Card>
  )
}

type ContentProps = {
  surveyId?: string
  filters: VersionFilters
  onFilterChange: (changes: Partial<VersionFilters>) => void
  onClearFilters: () => void
}

const SurveyVersionHistoryContent: React.FC<ContentProps> = ({
  surveyId,
  filters,
  onFilterChange,
  onClearFilters,
}) => {
  const [searchInput, setSearchInput] = useState(filters.search)
  const [page, setPage] = useState(1)
  const [selectedId, setSelectedId] = useState<string | undefined>()
  const [drafts, setDrafts] = useState<Record<string, VersionDraft>>({})
  const [renamingId, setRenamingId] = useState<string | null>(null)
  const [restoreNotice, setRestoreNotice] = useState<{
    previousVersionId: string | null
  } | null>(null)
  const [draftUpdatedAt, setDraftUpdatedAt] = useState<Date | string>()
  const tz = useDisplayTimezone()
  const cardRefs = useRef<Record<string, HTMLButtonElement | null>>({})
  const detailRef = useRef<HTMLDivElement | null>(null)

  const {
    versions,
    versionCount,
    retention,
    isLoading,
    isFetching,
    isError,
    error,
    refetch,
  } = useSurveyVersionList({
    surveyId,
    page,
    perPage: 20,
    kind: filters.kind || undefined,
    search: filters.search || undefined,
    actorId: filters.actorId || undefined,
    pinnedOnly: filters.pinnedOnly,
  })

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- sync local input when the URL query string changes (back/forward)
    setSearchInput(filters.search)
  }, [filters.search])

  useEffect(() => {
    const timer = setTimeout(() => {
      if (searchInput !== filters.search) {
        onFilterChange({ search: searchInput })
      }
    }, 300)
    return () => clearTimeout(timer)
  }, [searchInput, filters.search, onFilterChange])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reset paging when external URL filters change
    setPage(1)
  }, [filters.kind, filters.search, filters.actorId, filters.pinnedOnly])

  const hasFilters =
    Boolean(filters.search) ||
    Boolean(filters.kind) ||
    Boolean(filters.actorId) ||
    filters.pinnedOnly

  const activeId = useMemo(() => {
    if (selectedId && versions.some((version) => version._id === selectedId)) {
      return selectedId
    }
    return versions[0]?._id
  }, [selectedId, versions])

  const selected = useMemo(
    () => versions.find((version) => version._id === activeId),
    [versions, activeId],
  )

  const hasOpenEditSession = versions.some(
    (version) => version.kind === 'editSession' && version.closedAt === null,
  )

  const anyDirty = versions.some((version) =>
    isVersionDirty(version, drafts[version._id]),
  )

  useEffect(() => {
    if (!anyDirty) return
    const handler = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', handler)
    return () => window.removeEventListener('beforeunload', handler)
  }, [anyDirty])

  const actors = useMemo(() => {
    const map = new Map<string, string>()
    for (const version of versions) {
      if (!map.has(version.createdById)) {
        map.set(version.createdById, actorName(version))
      }
    }
    return [...map.entries()].map(([_id, name]) => ({ _id, name }))
  }, [versions])

  const dayGroups = useMemo(() => {
    const now = new Date()
    const groups = new Map<
      string,
      { label: string; versions: SurveyVersionWithMeta[] }
    >()
    for (const version of versions) {
      const key = dayKey(version.createdAt, tz)
      const existing = groups.get(key)
      if (existing) {
        existing.versions.push(version)
      } else {
        groups.set(key, {
          label: dayHeading(version.createdAt, tz, now),
          versions: [version],
        })
      }
    }
    return [...groups.values()]
  }, [versions, tz])

  const selectVersion = useCallback((versionId: string, moveFocus = false) => {
    setSelectedId(versionId)
    if (moveFocus) {
      cardRefs.current[versionId]?.focus()
    }
    if (
      typeof window !== 'undefined' &&
      window.innerWidth < 768 &&
      detailRef.current?.scrollIntoView
    ) {
      detailRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }, [])

  const handleCardKeyDown = (
    event: React.KeyboardEvent<HTMLButtonElement>,
    index: number,
  ) => {
    let nextIndex: number | null = null
    if (event.key === 'ArrowDown')
      nextIndex = Math.min(index + 1, versions.length - 1)
    if (event.key === 'ArrowUp') nextIndex = Math.max(index - 1, 0)
    if (event.key === 'Home') nextIndex = 0
    if (event.key === 'End') nextIndex = versions.length - 1
    if (nextIndex === null) return
    event.preventDefault()
    const next = versions[nextIndex]
    if (!next) return
    selectVersion(next._id, true)
  }

  const getDraft = (version: SurveyVersion): VersionDraft =>
    drafts[version._id] ?? {
      label: version.label ?? '',
      notes: version.notes ?? '',
    }

  const setDraft = (version: SurveyVersion, draft: VersionDraft) => {
    setDrafts((previous) => ({ ...previous, [version._id]: draft }))
  }

  const clearDraft = (versionId: string) => {
    setDrafts((previous) => {
      const next = { ...previous }
      delete next[versionId]
      return next
    })
  }

  const latestVersionId = versions[0]?._id

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <TimezoneNotice timezone={tz} mode="project" />
        <div className="text-xs text-muted-foreground">
          {versionCount} version(s)
        </div>
      </div>

      <FilterBar
        filters={filters}
        actors={actors}
        searchInput={searchInput}
        onSearchInput={setSearchInput}
        onChange={onFilterChange}
        onClear={() => {
          setSearchInput('')
          onClearFilters()
        }}
      />

      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-2 md:max-h-96 md:overflow-y-auto md:pr-1">
          <Card className="gap-0 border-dashed py-4">
            <CardContent className="space-y-1 px-4">
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium">Current draft</span>
                <Badge variant="secondary">Live</Badge>
              </div>
              <div className="text-xs text-muted-foreground">
                {draftUpdatedAt
                  ? `Last saved ${formatDateTimeLong(draftUpdatedAt, tz)}`
                  : 'Latest saved draft state'}
              </div>
            </CardContent>
          </Card>

          {isError && (
            <Alert variant="destructive">
              <AlertDescription className="space-y-2">
                <p>{error || 'Could not load version history.'}</p>
                <Button variant="outline" size="sm" onClick={() => refetch?.()}>
                  Retry
                </Button>
              </AlertDescription>
            </Alert>
          )}

          {isLoading && versions.length === 0 && (
            <div className="space-y-2" aria-label="Loading versions">
              {[0, 1, 2, 3].map((index) => (
                <Card key={index} className="gap-0 py-4">
                  <CardContent className="space-y-2 px-4">
                    <Skeleton className="h-4 w-32" />
                    <Skeleton className="h-3 w-48" />
                  </CardContent>
                </Card>
              ))}
            </div>
          )}

          {!isLoading &&
            !isError &&
            versions.length === 0 &&
            (hasFilters ? (
              <Card className="gap-0 py-4">
                <CardContent className="space-y-2 px-4 text-sm">
                  <p>No versions match</p>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setSearchInput('')
                      onClearFilters()
                    }}
                  >
                    Clear filters
                  </Button>
                </CardContent>
              </Card>
            ) : (
              <p className="text-sm text-muted-foreground">
                No versions recorded yet.
              </p>
            ))}

          {dayGroups.map((group) => (
            <div key={group.label} className="space-y-2">
              <div className="sticky top-0 z-10 bg-background py-1 text-xs font-medium text-muted-foreground">
                {group.label}
              </div>
              {group.versions.map((version) => {
                const index = versions.findIndex(
                  (candidate) => candidate._id === version._id,
                )
                const isSelected = version._id === activeId
                const meta = KIND_META[version.kind]
                const KindIcon = meta.icon
                const pinnedReason =
                  version.pinnedReason ?? surveyVersionPinnedReason(version)
                const pinned = isSurveyVersionPinned(version)
                const isOpenEditSession =
                  version.kind === 'editSession' && version.closedAt === null
                const retentionLabel = retentionText(version, retention, tz)
                const rename = renamingId === version._id
                return (
                  <Card
                    key={version._id}
                    className={cn(
                      'relative gap-0 py-0 transition-colors',
                      isSelected
                        ? 'border-primary bg-accent'
                        : 'border-border hover:bg-muted',
                    )}
                  >
                    {rename ? (
                      <InlineRename
                        surveyId={surveyId}
                        version={version}
                        onDone={() => setRenamingId(null)}
                      />
                    ) : (
                      <button
                        ref={(element) => {
                          cardRefs.current[version._id] = element
                        }}
                        type="button"
                        aria-current={isSelected ? 'true' : undefined}
                        className="w-full rounded-xl p-3 pr-24 text-left text-sm"
                        onClick={() => selectVersion(version._id)}
                        onKeyDown={(event) => handleCardKeyDown(event, index)}
                      >
                        <div className="flex items-center gap-2">
                          {isSelected && (
                            <Check className="h-4 w-4 shrink-0 text-primary" />
                          )}
                          <span className="truncate font-medium">
                            {versionLabel(version)}
                          </span>
                          {isOpenEditSession && (
                            <Badge variant="outline">Open</Badge>
                          )}
                          {pinned && (
                            <Badge variant="outline">
                              <Pin className="mr-1 h-3 w-3" />
                              Pinned
                            </Badge>
                          )}
                          {isSelected && (
                            <span className="sr-only">Selected</span>
                          )}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
                          <Badge variant="outline">
                            <KindIcon className="mr-1 h-3 w-3" />
                            {meta.label}
                          </Badge>
                          <span>{relativeTime(version.createdAt, tz)}</span>
                          <span>·</span>
                          <span>{actorName(version)}</span>
                        </div>
                        {version.provenance && (
                          <div className="mt-1 truncate text-xs text-muted-foreground">
                            Automated:{' '}
                            {[
                              version.provenance.provider,
                              version.provenance.model,
                            ]
                              .filter(Boolean)
                              .join(' / ') || version.provenance.source}
                          </div>
                        )}
                        {version.notes && (
                          <div className="mt-1 line-clamp-2 text-xs">
                            {version.notes}
                          </div>
                        )}
                        {retentionLabel && (
                          <div className="mt-1 text-xs text-muted-foreground">
                            {retentionLabel}
                          </div>
                        )}
                      </button>
                    )}
                    <div className="absolute top-2 right-2 flex items-center gap-1">
                      {pinnedReason !== 'kind' && !rename && (
                        <PinControl surveyId={surveyId} version={version} />
                      )}
                      {isSelected && !rename && (
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label="Rename version"
                          onClick={(event) => {
                            event.stopPropagation()
                            setRenamingId(version._id)
                          }}
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                  </Card>
                )
              })}
            </div>
          ))}

          {versions.length < versionCount && (
            <div className="flex justify-center py-2">
              <Button
                variant="outline"
                size="sm"
                disabled={isFetching}
                onClick={() => setPage((previous) => previous + 1)}
              >
                {isFetching ? 'Loading...' : 'Load more versions'}
              </Button>
            </div>
          )}
        </div>

        <div ref={detailRef} className="min-w-0">
          {restoreNotice && (
            <RestoreSuccessNotice
              surveyId={surveyId}
              previousVersionId={restoreNotice.previousVersionId}
              onDismiss={() => setRestoreNotice(null)}
              onRestored={() => {
                setSelectedId(undefined)
                setRestoreNotice(null)
              }}
            />
          )}
          {selected ? (
            <VersionDetail
              key={selected._id}
              surveyId={surveyId}
              version={selected}
              allVersions={versions}
              draft={getDraft(selected)}
              isDirty={isVersionDirty(selected, getDraft(selected))}
              hasOpenEditSession={hasOpenEditSession}
              retention={retention}
              latestVersionId={latestVersionId}
              onDraftChange={(draft) => setDraft(selected, draft)}
              onSaved={() => clearDraft(selected._id)}
              onDiscard={() => clearDraft(selected._id)}
              onSelectVersion={(versionId) => selectVersion(versionId, true)}
              onCurrentLoaded={setDraftUpdatedAt}
              onRestored={({ newVersionId, previousVersionId }) => {
                setDrafts({})
                setRenamingId(null)
                if (newVersionId) setSelectedId(newVersionId)
                setRestoreNotice({ previousVersionId })
              }}
            />
          ) : (
            !isLoading && (
              <p className="text-sm text-muted-foreground">
                Select a version to inspect and restore it.
              </p>
            )
          )}
        </div>
      </div>
    </div>
  )
}

const RoutedSurveyVersionHistory: React.FC<Props> = ({ surveyId }) => {
  const [searchParams, setSearchParams] = useSearchParams()
  const filters: VersionFilters = {
    search: searchParams.get('q') ?? '',
    kind: (searchParams.get('kind') ?? '') as SurveyVersionKind | '',
    actorId: searchParams.get('actor') ?? '',
    pinnedOnly: searchParams.get('pinned') === '1',
  }

  const onFilterChange = useCallback(
    (changes: Partial<VersionFilters>) => {
      setSearchParams(
        (previous) => {
          const next = new URLSearchParams(previous)
          if ('search' in changes) {
            if (changes.search) next.set('q', changes.search)
            else next.delete('q')
          }
          if ('kind' in changes) {
            if (changes.kind) next.set('kind', changes.kind)
            else next.delete('kind')
          }
          if ('actorId' in changes) {
            if (changes.actorId) next.set('actor', changes.actorId)
            else next.delete('actor')
          }
          if ('pinnedOnly' in changes) {
            if (changes.pinnedOnly) next.set('pinned', '1')
            else next.delete('pinned')
          }
          return next
        },
        { replace: true },
      )
    },
    [setSearchParams],
  )

  const onClearFilters = useCallback(() => {
    setSearchParams(
      (previous) => {
        const next = new URLSearchParams(previous)
        next.delete('q')
        next.delete('kind')
        next.delete('actor')
        next.delete('pinned')
        return next
      },
      { replace: true },
    )
  }, [setSearchParams])

  return (
    <SurveyVersionHistoryContent
      surveyId={surveyId}
      filters={filters}
      onFilterChange={onFilterChange}
      onClearFilters={onClearFilters}
    />
  )
}

const LocalSurveyVersionHistory: React.FC<Props> = ({ surveyId }) => {
  const [filters, setFilters] = useState<VersionFilters>({
    search: '',
    kind: '',
    actorId: '',
    pinnedOnly: false,
  })
  const onFilterChange = useCallback((changes: Partial<VersionFilters>) => {
    setFilters((previous) => ({ ...previous, ...changes }))
  }, [])
  const onClearFilters = useCallback(() => {
    setFilters({ search: '', kind: '', actorId: '', pinnedOnly: false })
  }, [])

  return (
    <SurveyVersionHistoryContent
      surveyId={surveyId}
      filters={filters}
      onFilterChange={onFilterChange}
      onClearFilters={onClearFilters}
    />
  )
}

export const SurveyVersionHistory: React.FC<Props> = ({ surveyId }) => {
  const inRouter = useInRouterContext()
  return inRouter ? (
    <RoutedSurveyVersionHistory surveyId={surveyId} />
  ) : (
    <LocalSurveyVersionHistory surveyId={surveyId} />
  )
}

export default SurveyVersionHistory

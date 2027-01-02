import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { SurveyVersion } from 'veysur-common'

import { SurveyVersionHistory } from './SurveyVersionHistory'
import {
  useSurveyVersionCompareWithCurrent,
  useSurveyVersionList,
  useSurveyVersionRestore,
  useSurveyVersionUpdate,
} from './hook'

jest.mock('appAdmin/hook', () => ({
  useDisplayTimezone: () => 'UTC',
}))

jest.mock('./hook', () => ({
  useSurveyVersionList: jest.fn(),
  useSurveyVersionCompareWithCurrent: jest.fn(),
  useSurveyVersionUpdate: jest.fn(),
  useSurveyVersionRestore: jest.fn(),
  useSurveyVersionGet: () => ({
    survey: null,
    participantAttributes: [],
    participantAttributesByLanguage: {},
    hasContent: false,
    isMissingData: true,
    isLoading: false,
    isError: false,
    error: null,
    refetch: jest.fn(),
  }),
}))

const mockUseSurveyVersionList = jest.mocked(useSurveyVersionList)
const mockUseSurveyVersionCompareWithCurrent = jest.mocked(
  useSurveyVersionCompareWithCurrent,
)
const mockUseSurveyVersionUpdate = jest.mocked(useSurveyVersionUpdate)
const mockUseSurveyVersionRestore = jest.mocked(useSurveyVersionRestore)

const buildVersion = (
  overrides: Partial<ConstructorParameters<typeof SurveyVersion>[0]> = {},
) =>
  new SurveyVersion({
    _id: 'V1',
    surveyId: 'S1',
    createdById: 'U1',
    kind: 'manual',
    pinned: false,
    label: null,
    notes: null,
    contentHash: 'a'.repeat(64),
    stateHash: 'b'.repeat(64),
    sourceVersionId: null,
    publishSnapshotId: null,
    sessionKey: null,
    provenance: null,
    createdAt: new Date('2026-01-01T00:00:00Z'),
    updatedAt: new Date('2026-01-01T00:00:00Z'),
    closedAt: null,
    createdBy: {
      _id: 'U1',
      nameFirst: 'Jane',
      nameLast: 'Doe',
    },
    ...overrides,
  })

const version = buildVersion()

const mockList = (
  versions: SurveyVersion[],
  overrides: Partial<ReturnType<typeof useSurveyVersionList>> = {},
) => {
  const refetch = jest.fn()
  mockUseSurveyVersionList.mockReturnValue({
    versions,
    versionCount: versions.length,
    retention: { thinAfterDays: 7, retentionDays: 30 },
    isLoading: false,
    isFetching: false,
    isError: false,
    error: null,
    refetch,
    ...overrides,
  })
  return refetch
}

const setupHookMocks = () => {
  const updateVersion = jest.fn().mockResolvedValue({ version })
  const restoreVersion = jest.fn().mockResolvedValue({
    version: buildVersion({ _id: 'V2', kind: 'restore' }),
    restoredFrom: 'V1',
    previousVersionId: 'V1',
  })
  mockUseSurveyVersionCompareWithCurrent.mockReturnValue({
    comparison: null,
    version: null,
    current: null,
    isLoading: false,
    error: null,
    refetch: jest.fn(),
  })
  mockUseSurveyVersionUpdate.mockReturnValue({
    updateVersion,
    isLoading: false,
    error: null,
    reset: jest.fn(),
  })
  mockUseSurveyVersionRestore.mockReturnValue({
    restoreVersion,
    isLoading: false,
    error: null,
    reset: jest.fn(),
  })
  return { updateVersion, restoreVersion }
}

describe('SurveyVersionHistory', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    setupHookMocks()
  })

  it('renders the version timeline inline with compact metadata', () => {
    mockList([version])

    render(<SurveyVersionHistory surveyId="S1" />)

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getAllByText('Jane Doe').length).toBeGreaterThan(0)
    expect(screen.queryByText(/U1/)).not.toBeInTheDocument()
    expect(screen.getByText('Project timezone: UTC')).toBeInTheDocument()
    expect(screen.getByText('Current draft')).toBeInTheDocument()
    expect(screen.getByText('Restore this version')).toBeInTheDocument()
    expect(
      screen.getByText('Changes from this version to the current draft'),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Manual/ })).toHaveAttribute(
      'aria-current',
      'true',
    )
  })

  it('shows a neutral label instead of the user ID when names are blank', () => {
    mockList([
      buildVersion({
        createdBy: { _id: 'U1', nameFirst: '', nameLast: '' },
      }),
    ])

    render(<SurveyVersionHistory surveyId="S1" />)

    expect(screen.getAllByText('Unknown user').length).toBeGreaterThan(0)
    expect(screen.queryByText(/U1/)).not.toBeInTheDocument()
  })

  it('shows the empty state when no versions are recorded', () => {
    mockList([])

    render(<SurveyVersionHistory surveyId="S1" />)

    expect(screen.getByText('No versions recorded yet.')).toBeInTheDocument()
  })

  it('renders an error alert with retry instead of the empty state', () => {
    const refetch = mockList([], {
      isError: true,
      error: 'Network failed',
    })

    render(<SurveyVersionHistory surveyId="S1" />)

    expect(screen.getByText('Network failed')).toBeInTheDocument()
    expect(
      screen.queryByText('No versions recorded yet.'),
    ).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
    expect(refetch).toHaveBeenCalled()
  })

  it('renders skeleton rows while loading', () => {
    mockList([], { isLoading: true })

    render(<SurveyVersionHistory surveyId="S1" />)

    expect(screen.getByLabelText('Loading versions')).toBeInTheDocument()
    expect(screen.queryByText('Loading...')).not.toBeInTheDocument()
  })

  it('offers load more when more versions exist', () => {
    mockList([version], { versionCount: 25 })

    render(<SurveyVersionHistory surveyId="S1" />)

    const button = screen.getByRole('button', { name: 'Load more versions' })
    fireEvent.click(button)
    expect(mockUseSurveyVersionList).toHaveBeenLastCalledWith(
      expect.objectContaining({ page: 2, perPage: 20 }),
    )
  })

  it('tracks dirty metadata state, saves and cancels', async () => {
    const { updateVersion } = setupHookMocks()
    mockList([version])

    render(<SurveyVersionHistory surveyId="S1" />)

    const save = screen.getByRole('button', { name: /Save label and notes/ })
    expect(save).toBeDisabled()

    fireEvent.change(screen.getByLabelText('Label'), {
      target: { value: 'Baseline' },
    })
    expect(screen.getByText('Unsaved changes')).toBeInTheDocument()
    expect(save).toBeEnabled()

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.getByLabelText('Label')).toHaveValue('')

    fireEvent.change(screen.getByLabelText('Label'), {
      target: { value: 'Baseline' },
    })
    fireEvent.click(save)

    await waitFor(() =>
      expect(updateVersion).toHaveBeenCalledWith({
        label: 'Baseline',
        notes: null,
      }),
    )
    expect(
      await screen.findByText('Label and notes saved.'),
    ).toBeInTheDocument()
  })

  it('supports keyboard navigation between versions', () => {
    const first = buildVersion({
      _id: 'V1',
      label: 'First',
      createdAt: new Date(),
      updatedAt: new Date(),
    })
    const second = buildVersion({
      _id: 'V2',
      label: 'Second',
      createdAt: new Date(),
      updatedAt: new Date(),
    })
    mockList([first, second])

    render(<SurveyVersionHistory surveyId="S1" />)

    const firstButton = screen.getByRole('button', { name: /First/ })
    const secondButton = screen.getByRole('button', { name: /Second/ })
    expect(firstButton).toHaveAttribute('aria-current', 'true')
    firstButton.focus()
    fireEvent.keyDown(firstButton, { key: 'ArrowDown' })
    expect(secondButton).toHaveAttribute('aria-current', 'true')
    expect(secondButton).toHaveFocus()

    fireEvent.keyDown(secondButton, { key: 'Home' })
    expect(firstButton).toHaveAttribute('aria-current', 'true')
  })

  it('groups versions by day with Today and Yesterday headings', () => {
    const now = new Date()
    const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000)
    mockList([
      buildVersion({ _id: 'V1', createdAt: now, updatedAt: now }),
      buildVersion({ _id: 'V2', createdAt: yesterday, updatedAt: yesterday }),
    ])

    render(<SurveyVersionHistory surveyId="S1" />)

    expect(screen.getByText('Today')).toBeInTheDocument()
    expect(screen.getByText('Yesterday')).toBeInTheDocument()
  })

  it('confirms restore with readable impact and offers undo', async () => {
    const { restoreVersion } = setupHookMocks()
    mockList([version])

    render(<SurveyVersionHistory surveyId="S1" />)

    fireEvent.click(
      screen.getByRole('button', { name: 'Restore this version' }),
    )
    expect(
      screen.getByText(/Restoring replaces the current draft/),
    ).toBeInTheDocument()
    const confirm = screen.getByRole('button', { name: 'Confirm restore' })
    await waitFor(() => expect(confirm).toHaveFocus())

    fireEvent.click(confirm)
    await waitFor(() => expect(restoreVersion).toHaveBeenCalled())
    expect(await screen.findByText('Version restored.')).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Undo restore' }),
    ).toBeInTheDocument()
  })

  it('marks kind-pinned versions as kept automatically', () => {
    mockList([
      buildVersion({
        kind: 'publish',
        createdAt: new Date(),
        updatedAt: new Date(),
      }),
    ])

    render(<SurveyVersionHistory surveyId="S1" />)

    expect(
      screen.getAllByText('Kept automatically by retention').length,
    ).toBeGreaterThan(0)
    expect(screen.queryByRole('button', { name: /Pin version/ })).toBeNull()
  })
})

import {
  isSurveyVersionPinned,
  surveyVersionPinnedReason,
  surveyVersionRetentionStatus,
  SURVEY_VERSION_RETENTION_DAYS,
  SURVEY_VERSION_THIN_AFTER_DAYS,
} from './SurveyVersionRetention'

describe('SurveyVersionRetention', () => {
  const now = new Date('2026-12-31T12:00:00.000Z')

  it('pins kinds automatically', () => {
    for (const kind of [
      'agentTurn',
      'publish',
      'import',
      'restore',
      'manual',
    ]) {
      expect(surveyVersionPinnedReason({ kind, pinned: false })).toBe('kind')
      expect(isSurveyVersionPinned({ kind, pinned: false })).toBe(true)
    }
    expect(
      surveyVersionPinnedReason({ kind: 'editSession', pinned: false }),
    ).toBeNull()
  })

  it('pins labelled-free edit sessions only when explicitly pinned', () => {
    expect(
      surveyVersionPinnedReason({ kind: 'editSession', pinned: true }),
    ).toBe('manual')
    expect(isSurveyVersionPinned({ kind: 'editSession', pinned: true })).toBe(
      true,
    )
  })

  it('reports kept and thinning windows for unpinned edit sessions', () => {
    const fresh = surveyVersionRetentionStatus(
      {
        kind: 'editSession',
        pinned: false,
        createdAt: new Date('2026-12-29T00:00:00.000Z'),
      },
      undefined,
      now,
    )
    expect(fresh.state).toBe('kept')
    expect(fresh.thinAfterAt?.toISOString()).toBe(
      new Date(
        new Date('2026-12-29T00:00:00.000Z').getTime() +
          SURVEY_VERSION_THIN_AFTER_DAYS * 24 * 60 * 60 * 1000,
      ).toISOString(),
    )
    expect(fresh.retainedUntil?.toISOString()).toBe(
      new Date(
        new Date('2026-12-29T00:00:00.000Z').getTime() +
          SURVEY_VERSION_RETENTION_DAYS * 24 * 60 * 60 * 1000,
      ).toISOString(),
    )

    const old = surveyVersionRetentionStatus(
      {
        kind: 'editSession',
        pinned: false,
        createdAt: new Date('2026-12-01T00:00:00.000Z'),
      },
      { thinAfterDays: 7, retentionDays: 30 },
      now,
    )
    expect(old.state).toBe('thinning')
  })

  it('returns no retention deadline for pinned versions', () => {
    const status = surveyVersionRetentionStatus(
      { kind: 'publish', pinned: false, createdAt: new Date('2020-01-01') },
      undefined,
      now,
    )
    expect(status.state).toBe('pinned')
    expect(status.thinAfterAt).toBeNull()
    expect(status.retainedUntil).toBeNull()
  })
})

// cspell:disable
import {
  generateSurveyContentHash,
  generateSurveyHash,
  generateSurveyLanguageHash,
  generateSnapshotContentHash,
  generateSurveyStateHash,
  generateSurveyStructuralHash,
} from './generateSurveyHash'
import { Survey } from '../model/constructor/Survey'
import { SettingSurvey } from '../model/constructor/SettingSurvey'
import { SurveyLanguage } from '../model/constructor/SurveyLanguage'

describe('generateSurveyStructuralHash (alias generateSurveyHash)', () => {
  const settingSurvey = new SettingSurvey({
    language: { default: 'en', options: ['en'] },
  })

  const createMinimalSurvey = (overrides = {}) => {
    return new Survey({
      _id: 'survey-1',
      name: 'Test Survey',
      createdById: 'user-1',
      title: {},
      attributes: {},
      elements: [],
      sections: [],
      elementIds: [],
      sectionIds: [],
      createdAt: new Date('2025-01-01'),
      updatedAt: new Date('2025-01-01'),
      ...overrides,
    })
  }

  test('generates identical hash for identical surveys', () => {
    const survey1 = createMinimalSurvey({
      elements: [{ _id: 'q1', text: {}, type: 'text' }],
      elementIds: ['q1'],
    })
    const survey2 = createMinimalSurvey({
      elements: [{ _id: 'q1', text: {}, type: 'text' }],
      elementIds: ['q1'],
    })

    expect(generateSurveyHash(survey1, settingSurvey)).toBe(
      generateSurveyHash(survey2, settingSurvey),
    )
    expect(generateSurveyHash(survey1, settingSurvey)).toHaveLength(64)
  })

  test('is the same as generateSurveyStructuralHash', () => {
    const survey = createMinimalSurvey()
    expect(generateSurveyHash(survey, settingSurvey)).toBe(
      generateSurveyStructuralHash(survey, settingSurvey),
    )
  })

  test('produces the same hash for surveys that differ only in L10n text', () => {
    const survey1 = createMinimalSurvey({
      elements: [{ _id: 'q1', text: { en: 'Hello' }, type: 'text' }],
      elementIds: ['q1'],
    })
    const survey2 = createMinimalSurvey({
      elements: [{ _id: 'q1', text: { en: 'Bonjour' }, type: 'text' }],
      elementIds: ['q1'],
    })

    expect(generateSurveyStructuralHash(survey1, settingSurvey)).toBe(
      generateSurveyStructuralHash(survey2, settingSurvey),
    )
  })

  test('ignores metadata fields (name field)', () => {
    const survey1 = createMinimalSurvey({
      name: 'Survey A',
      elements: [{ _id: 'q1', text: {}, type: 'text' }],
      elementIds: ['q1'],
    })
    const survey2 = createMinimalSurvey({
      name: 'Survey B',
      elements: [{ _id: 'q1', text: {}, type: 'text' }],
      elementIds: ['q1'],
    })

    expect(generateSurveyHash(survey1, settingSurvey)).toBe(
      generateSurveyHash(survey2, settingSurvey),
    )
  })

  test('publishPrep is idempotent for hashing', () => {
    const survey = createMinimalSurvey({
      elements: [{ _id: 'q1', text: {}, type: 'text' }],
      elementIds: ['q1'],
    })
    const normalized = survey.publishPrep(settingSurvey)
    expect(generateSurveyHash(survey, settingSurvey)).toBe(
      generateSurveyHash(normalized, settingSurvey),
    )
  })

  test('detects question addition (structural change)', () => {
    const survey1 = createMinimalSurvey({
      elements: [{ _id: 'q1', text: {}, type: 'text' }],
      elementIds: ['q1'],
    })
    const survey2 = createMinimalSurvey({
      elements: [
        { _id: 'q1', text: {}, type: 'text' },
        { _id: 'q2', text: {}, type: 'text' },
      ],
      elementIds: ['q1', 'q2'],
    })

    expect(generateSurveyHash(survey1, settingSurvey)).not.toBe(
      generateSurveyHash(survey2, settingSurvey),
    )
  })

  test('detects question type change (structural change)', () => {
    const survey1 = createMinimalSurvey({
      elements: [{ _id: 'q1', text: {}, type: 'text' }],
      elementIds: ['q1'],
    })
    const survey2 = createMinimalSurvey({
      elements: [{ _id: 'q1', text: {}, type: 'radio' }],
      elementIds: ['q1'],
    })

    expect(generateSurveyHash(survey1, settingSurvey)).not.toBe(
      generateSurveyHash(survey2, settingSurvey),
    )
  })

  test('hash is deterministic and repeatable', () => {
    const survey = createMinimalSurvey({
      elements: [{ _id: 'q1', text: {}, type: 'text' }],
      elementIds: ['q1'],
    })
    const h1 = generateSurveyHash(survey, settingSurvey)
    const h2 = generateSurveyHash(survey, settingSurvey)
    const h3 = generateSurveyHash(survey, settingSurvey)
    expect(h1).toBe(h2)
    expect(h2).toBe(h3)
  })
})

describe('generateSurveyStateHash', () => {
  const settingSurvey = new SettingSurvey({
    language: { default: 'en', options: ['en'] },
  })
  const baseState = () => ({
    survey: {
      _id: 'survey-1',
      name: 'Survey A',
      title: { en: 'Title' },
      createdById: 'user-1',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
      language: { default: 'en', options: ['en'] },
      elements: [
        {
          _id: 'q1',
          type: 'text',
          code: 'Q1',
          sectionId: 's1',
          createdById: 'user-1',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      sections: [
        {
          _id: 's1',
          code: 'S1',
          kind: 'group',
          createdById: 'user-1',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      elementIds: ['q1'],
      sectionIds: ['s1'],
    },
    languages: [
      { languageCode: 'en', data: { title: 'Title', elements: {} } },
      { languageCode: 'fr', data: { title: 'Titre', elements: {} } },
    ],
    participantAttribute: {
      attributes: [
        { name: 'dept', required: false, internal: false, example: null },
      ],
    },
    participantAttributeLanguages: [
      { languageCode: 'en', data: { dept: { label: 'Department' } } },
    ],
  })

  test('is deterministic regardless of object key order', () => {
    const state = baseState()
    const reordered = {
      participantAttributeLanguages: state.participantAttributeLanguages,
      participantAttribute: state.participantAttribute,
      languages: state.languages,
      survey: Object.fromEntries(Object.entries(state.survey).reverse()),
    }
    expect(generateSurveyStateHash(state)).toBe(
      generateSurveyStateHash(reordered),
    )
  })

  test('includes name, settings, languages and participant attributes', () => {
    const state = baseState()
    const base = generateSurveyStateHash(state)
    expect(
      generateSurveyStateHash({
        ...state,
        survey: { ...state.survey, name: 'Survey B' },
      }),
    ).not.toBe(base)
    expect(
      generateSurveyStateHash({
        ...state,
        survey: {
          ...state.survey,
          language: { default: 'fr', options: ['en'] },
        },
      }),
    ).not.toBe(base)
    expect(
      generateSurveyStateHash({
        ...state,
        languages: [{ languageCode: 'en', data: { title: 'Changed' } }],
      }),
    ).not.toBe(base)
    expect(
      generateSurveyStateHash({
        ...state,
        participantAttributeLanguages: [],
      }),
    ).not.toBe(base)
  })

  test('ignores volatile timestamps and actor metadata, including nested entities', () => {
    const state = baseState()
    const updated = {
      ...state,
      survey: {
        ...state.survey,
        createdAt: '2027-01-01T00:00:00.000Z',
        updatedAt: '2027-01-01T00:00:00.000Z',
        createdById: 'user-2',
        elements: state.survey.elements.map((element) => ({
          ...element,
          createdAt: '2027-01-01T00:00:00.000Z',
          updatedAt: '2027-01-01T00:00:00.000Z',
          createdById: 'user-2',
        })),
        sections: state.survey.sections.map((section) => ({
          ...section,
          createdAt: '2027-01-01T00:00:00.000Z',
          updatedAt: '2027-01-01T00:00:00.000Z',
          createdById: 'user-2',
        })),
      },
    }
    expect(generateSurveyStateHash(updated)).toBe(
      generateSurveyStateHash(state),
    )
  })

  test('publish content hash omits fields the state hash includes', () => {
    const state = baseState()
    const renamed = {
      ...state,
      survey: { ...state.survey, name: 'Survey B' },
    }
    expect(generateSurveyStateHash(renamed)).not.toBe(
      generateSurveyStateHash(state),
    )
    expect(generateSurveyContentHash(renamed, settingSurvey)).toBe(
      generateSurveyContentHash(state, settingSurvey),
    )
  })

  test('publish content hash matches the structural hash pipeline', () => {
    const survey = new Survey({
      _id: 'survey-1',
      name: 'Survey A',
      language: { default: 'en', options: ['en'] },
    })
    expect(
      generateSurveyContentHash(
        { survey, languages: [], participantAttribute: null },
        settingSurvey,
      ),
    ).toBe(
      generateSnapshotContentHash(
        generateSurveyHash(survey, settingSurvey),
        [],
      ),
    )
  })
})

describe('generateSurveyLanguageHash', () => {
  const makeLang = (data: SurveyLanguage['data']): SurveyLanguage =>
    new SurveyLanguage({
      surveyId: 's1',
      languageCode: 'en',
      data,
    })

  test('produces a 64-char hex hash', () => {
    const hash = generateSurveyLanguageHash(makeLang({ title: 'Hello' }))
    expect(hash).toHaveLength(64)
    expect(hash).toMatch(/^[0-9a-f]+$/)
  })

  test('same text → same hash', () => {
    const a = generateSurveyLanguageHash(makeLang({ title: 'Hello' }))
    const b = generateSurveyLanguageHash(makeLang({ title: 'Hello' }))
    expect(a).toBe(b)
  })

  test('different text → different hash', () => {
    const a = generateSurveyLanguageHash(makeLang({ title: 'Hello' }))
    const b = generateSurveyLanguageHash(makeLang({ title: 'Bonjour' }))
    expect(a).not.toBe(b)
  })

  test('empty text → deterministic hash', () => {
    const a = generateSurveyLanguageHash(makeLang({}))
    const b = generateSurveyLanguageHash(makeLang({}))
    expect(a).toBe(b)
  })
})

describe('generateSnapshotContentHash', () => {
  test('produces a 64-char hex hash', () => {
    const hash = generateSnapshotContentHash('a'.repeat(64), ['b'.repeat(64)])
    expect(hash).toHaveLength(64)
  })

  test('same inputs → same hash', () => {
    const a = generateSnapshotContentHash('a'.repeat(64), [
      'b'.repeat(64),
      'c'.repeat(64),
    ])
    const b = generateSnapshotContentHash('a'.repeat(64), [
      'b'.repeat(64),
      'c'.repeat(64),
    ])
    expect(a).toBe(b)
  })

  test('different language hashes → different composite hash', () => {
    const a = generateSnapshotContentHash('a'.repeat(64), ['b'.repeat(64)])
    const b = generateSnapshotContentHash('a'.repeat(64), ['c'.repeat(64)])
    expect(a).not.toBe(b)
  })

  test('different structural hash → different composite hash', () => {
    const a = generateSnapshotContentHash('a'.repeat(64), ['b'.repeat(64)])
    const b = generateSnapshotContentHash('x'.repeat(64), ['b'.repeat(64)])
    expect(a).not.toBe(b)
  })

  test('no language hashes → deterministic hash', () => {
    const a = generateSnapshotContentHash('a'.repeat(64), [])
    const b = generateSnapshotContentHash('a'.repeat(64), [])
    expect(a).toBe(b)
  })
})

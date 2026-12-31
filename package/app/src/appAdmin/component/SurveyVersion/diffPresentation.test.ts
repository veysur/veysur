import type { SurveyComparisonResult } from 'veysur-common'

import { presentSurveyDiff } from './diffPresentation'

const baseComparison = (
  overrides: Partial<SurveyComparisonResult['differences']> = {},
): SurveyComparisonResult => {
  const differences: SurveyComparisonResult['differences'] = {
    fields: [],
    l10n: [],
    collections: [],
    participantAttributes: [],
    participantAttributesL10n: [],
    reordering: {},
    ...overrides,
  }
  const totalChanges =
    differences.fields.length +
    differences.l10n.length +
    differences.collections.length +
    differences.participantAttributes.length +
    differences.participantAttributesL10n.length +
    (differences.reordering.groups ? 1 : 0) +
    (differences.reordering.questions ? 1 : 0)
  return {
    isEquivalent: totalChanges === 0,
    isCompatible: true,
    differences,
    summary: {
      totalChanges,
      addedItems: differences.collections.filter((d) => d.type === 'added')
        .length,
      removedItems: differences.collections.filter((d) => d.type === 'removed')
        .length,
      modifiedItems: differences.collections.filter(
        (d) => d.type === 'modified',
      ).length,
      reorderedCollections:
        (differences.reordering.groups ? 1 : 0) +
        (differences.reordering.questions ? 1 : 0),
    },
  }
}

describe('presentSurveyDiff', () => {
  it('returns a no changes summary for equivalent surveys', () => {
    const result = presentSurveyDiff(baseComparison())
    expect(result.isEquivalent).toBe(true)
    expect(result.summary).toBe('No changes')
    expect(result.groups).toHaveLength(0)
  })

  it('groups field and translated text differences with old and new values', () => {
    const result = presentSurveyDiff(
      baseComparison({
        fields: [
          {
            path: 'language.default',
            type: 'modified',
            oldValue: 'en',
            newValue: 'fr',
          },
        ],
        l10n: [
          {
            path: 'title',
            type: 'modified',
            language: 'en',
            oldValue: 'Old title',
            newValue: 'New title',
          },
        ],
      }),
    )

    const settings = result.groups.find((group) => group.key === 'settings')
    expect(settings?.changes[0].text).toContain('Language settings')
    expect(settings?.changes[0].text).toContain('"en"')
    expect(settings?.changes[0].text).toContain('"fr"')

    const translated = result.groups.find(
      (group) => group.key === 'translatedText',
    )
    expect(translated?.changes[0].text).toContain('Title (en) changed')
    expect(translated?.changes[0].oldValue).toBe('"Old title"')
    expect(translated?.changes[0].newValue).toBe('"New title"')
  })

  it('describes added questions and nested option changes', () => {
    const result = presentSurveyDiff(
      baseComparison({
        collections: [
          {
            path: 'questions[Q1]',
            type: 'added',
            itemId: 'Q1',
            itemType: 'question',
            newData: { code: 'Q1', text: { en: 'Age' } },
          },
          {
            path: 'questions[Q2]',
            type: 'modified',
            itemId: 'Q2',
            itemType: 'question',
            oldData: {
              code: 'Q2',
              text: { en: 'Colour' },
              answerOptions: [{ code: 'A1', label: { en: 'Red' } }],
            },
            newData: {
              code: 'Q2',
              text: { en: 'Colour' },
              answerOptions: [{ code: 'A1', label: { en: 'Crimson' } }],
            },
            differences: [
              {
                path: 'questions[Q2].answerOptions[A1].label.en',
                type: 'modified',
                oldValue: 'Red',
                newValue: 'Crimson',
              },
            ],
          },
        ],
      }),
    )

    const questions = result.groups.find((group) => group.key === 'questions')
    expect(questions?.changes[0].text).toBe('Added question: Question Age')
    const options = result.groups.find((group) => group.key === 'answerOptions')
    expect(options?.changes[0].text).toContain('Answer option Crimson')
    expect(options?.changes[0].text).toContain('label changed')
    expect(options?.changes[0].text).toContain('Red')
    expect(options?.changes[0].text).toContain('Crimson')
  })

  it('includes participant attributes and reordering', () => {
    const result = presentSurveyDiff(
      baseComparison({
        participantAttributes: [
          { type: 'added', name: 'department' },
          {
            type: 'modified',
            name: 'age',
            oldData: {
              name: 'age',
              required: false,
              internal: false,
              example: null,
            },
            newData: {
              name: 'age',
              required: true,
              internal: false,
              example: null,
            },
          },
        ],
        participantAttributesL10n: [
          {
            type: 'modified',
            name: 'department',
            language: 'en',
            field: 'label',
            oldValue: 'Department old',
            newValue: 'Department',
          },
        ],
        reordering: {
          questions: { oldOrder: ['Q1', 'Q2'], newOrder: ['Q2', 'Q1'] },
        },
      } as Partial<SurveyComparisonResult['differences']>),
    )

    const attributes = result.groups.find(
      (group) => group.key === 'participantAttributes',
    )
    expect(attributes?.changes.map((change) => change.text)).toEqual(
      expect.arrayContaining([
        'Added participant attribute: department',
        expect.stringContaining('Participant attribute age required changed'),
      ]),
    )
    const reordering = result.groups.find((group) => group.key === 'reordering')
    expect(reordering?.changes[0].text).toBe('Questions reordered')
  })
})

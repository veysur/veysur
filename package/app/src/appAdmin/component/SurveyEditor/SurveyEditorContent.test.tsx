import { render, screen } from '@testing-library/react'

import { SurveyEditorContent } from './SurveyEditorContent'

jest.mock('appAdmin/component/SurveyEditor', () => ({
  useSurveyEditorStore: (selector: (state: object) => unknown) =>
    selector({
      survey: {
        sections: { groups: () => [{ _id: 'S1' }] },
        elementIds: [],
        elements: { getBySectionId: () => [] },
      },
      defaults: undefined,
      setVirtuosoRef: jest.fn(),
    }),
}))

jest.mock('react-virtuoso', () => ({ Virtuoso: () => null }))
jest.mock('./SurveyLanguageSelector', () => ({
  SurveyLanguageSelector: () => null,
}))
jest.mock('./SurveyEditorEmpty', () => ({ SurveyEditorEmpty: () => null }))
jest.mock('./QuestionView', () => ({ QuestionView: () => null }))
jest.mock('./ContentView', () => ({ ContentView: () => null }))
jest.mock('./AddElementPanel', () => ({ AddElementPanel: () => null }))
jest.mock('./SurveyTitleInput', () => ({ SurveyTitleInput: () => null }))
jest.mock('./SurveyWelcomeMessage', () => ({
  SurveyWelcomeMessage: () => null,
}))
jest.mock('./SurveyThankYouMessage', () => ({
  SurveyThankYouMessage: () => null,
}))
jest.mock('./QuestionGroupView', () => ({ QuestionGroupView: () => null }))

describe('SurveyEditorContent spacing', () => {
  it('keeps the space above the first group compact', () => {
    render(<SurveyEditorContent />)

    expect(screen.getByTestId('survey-editor-top-row')).toHaveClass('mt-2')
    expect(screen.getByTestId('survey-content-wrapper')).toHaveClass(
      'mt-2',
      'mb-40',
    )
  })

  it('keeps the end spacer that the virtualised list overflows into', () => {
    render(<SurveyEditorContent />)

    expect(screen.getByTestId('survey-editor-end-spacer')).toHaveStyle({
      height: '20rem',
    })
  })
})

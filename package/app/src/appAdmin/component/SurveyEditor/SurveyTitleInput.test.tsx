import { render, screen } from '@testing-library/react'

import { SurveyTitleInput } from './SurveyTitleInput'

jest.mock('appAdmin/component/SurveyEditor', () => ({
  SURVEY_ENTITY_TYPE_TITLE: 'title',
  SURVEY_UI_ID_TITLE: 'survey-title',
  useSurveyEditorStore: (selector: (state: object) => unknown) =>
    selector({
      survey: { _id: 'S1', name: 'Survey', title: { getLang: () => 'Hello' } },
      surveyFocus: undefined,
      setSurveyFocus: jest.fn(),
      operations: {},
      langEditing: 'en',
      langDefault: 'en',
    }),
}))

jest.mock('./validation', () => ({
  useSurveyEditorValidation: () => ({ getFieldError: () => undefined }),
}))

jest.mock('appAdmin/component/ContentEditable', () => ({
  ContentEditable: ({ value }: { value: string }) => <span>{value}</span>,
}))

describe('SurveyTitleInput', () => {
  it('signals it is editable on hover and focus', () => {
    render(<SurveyTitleInput />)

    expect(screen.getByTestId('survey-title-underline')).toHaveClass(
      'group-hover:border-primary',
      'group-focus-within:border-primary',
    )
    expect(screen.getByTestId('survey-title-pencil')).toHaveClass(
      'opacity-0',
      'group-hover:opacity-100',
    )
  })
})

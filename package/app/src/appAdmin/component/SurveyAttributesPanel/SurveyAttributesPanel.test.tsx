import { render, screen } from '@testing-library/react'

import { SurveyAttributesPanel } from './SurveyAttributesPanel'

jest.mock('appAdmin/component/SurveyEditor', () => ({
  SURVEY_ENTITY_TYPE_SURVEY: 'survey',
  SURVEY_ENTITY_TYPE_TITLE: 'title',
  SURVEY_ENTITY_TYPE_NAME: 'name',
  SURVEY_ENTITY_TYPE_WELCOME: 'welcome',
  SURVEY_ENTITY_TYPE_SECTION: 'section',
  SURVEY_ENTITY_TYPE_ELEMENT: 'element',
  SURVEY_ENTITY_TYPE_THANK_YOU: 'thankYou',
  SURVEY_ENTITY_TYPE_ANSWER_OPTION: 'answerOption',
  SURVEY_ENTITY_TYPE_SUBQUESTION: 'subquestion',
  SURVEY_ENTITY_TYPE_CONTENT: 'content',
  useSurveyEditorStore: (selector: (state: object) => unknown) =>
    selector({
      operations: {},
      surveyFocus: { entityType: 'element', id: 'Q1' },
      langEditing: 'en',
    }),
}))

jest.mock('./hook', () => ({ useAttributeSets: () => [] }))

describe('SurveyAttributesPanel header', () => {
  it('uses a settings icon rather than a help icon', () => {
    render(<SurveyAttributesPanel entity={{ _id: 'Q1' } as never} />)

    expect(screen.getByText('Question Attributes')).toBeInTheDocument()
    const icon = screen.getByTestId('attributes-panel-icon')
    expect(icon).toHaveClass('lucide-sliders-horizontal')
    expect(icon).toHaveAttribute('aria-hidden', 'true')
  })
})

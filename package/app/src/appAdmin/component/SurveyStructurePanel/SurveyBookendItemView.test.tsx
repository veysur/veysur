import { render, screen } from '@testing-library/react'
import { Survey } from 'veysur-common'

import { SurveyTitleItemView } from './SurveyTitleItemView'
import { SurveyWelcomeItemView } from './SurveyWelcomeItemView'
import { SurveyThankYouItemView } from './SurveyThankYouItemView'

let surveyFocus: { entityType: string } | undefined

jest.mock('appAdmin/component/SurveyEditor', () => ({
  SURVEY_ENTITY_TYPE_TITLE: 'title',
  SURVEY_ENTITY_TYPE_WELCOME: 'welcome',
  SURVEY_ENTITY_TYPE_THANK_YOU: 'thankYou',
  useSurveyEditorFocus: () => ({ surveyFocus, setSurveyFocus: jest.fn() }),
  useSurveyEditorStore: (selector: (state: object) => unknown) =>
    selector({ defaults: undefined, scrollToEntity: jest.fn() }),
}))

const survey = new Survey({})

const rows = [
  ['Title', <SurveyTitleItemView key="t" survey={survey} />, 'title'],
  ['Welcome', <SurveyWelcomeItemView key="w" survey={survey} />, 'welcome'],
  ['Thank you', <SurveyThankYouItemView key="y" survey={survey} />, 'thankYou'],
] as const

describe.each(rows)('%s bookend row', (label, element, entityType) => {
  beforeEach(() => {
    surveyFocus = undefined
  })

  it('is small and muted with an icon until focused', () => {
    const { container } = render(element)

    const row = screen.getByText(label).closest('li')
    expect(row).toHaveClass('text-xs', 'text-muted-foreground')
    expect(row).not.toHaveClass('font-semibold')
    expect(container.querySelector('svg')).toBeInTheDocument()
  })

  it('reads as normal text when focused', () => {
    surveyFocus = { entityType }
    render(element)

    const row = screen.getByText(label).closest('li')
    expect(row).toHaveClass('text-foreground', 'font-medium')
    expect(row).not.toHaveClass('text-muted-foreground')
  })
})

import { fireEvent, render, screen } from '@testing-library/react'

import { SurveyStructurePanel } from './SurveyStructurePanel'

const setShowQuestionDetails = jest.fn()
let showQuestionDetails = false

const survey = {
  sections: { groups: () => [{ _id: 'S1' }, { _id: 'S2' }, { _id: 'S3' }] },
  elements: Object.assign([], {
    questions: () => new Array(9).fill({}),
    getBySectionId: () => [],
  }),
}

jest.mock('appAdmin/component/SurveyEditor', () => ({
  ...jest.requireActual('appAdmin/component/SurveyEditor'),
  useSurveyEditorFocus: () => ({
    surveyFocus: undefined,
    setSurveyFocus: jest.fn(),
  }),
  useSurveyEditorStore: (selector: (state: object) => unknown) =>
    selector({
      survey,
      operations: {},
      uiPrefs: { showQuestionDetails, collapsedGroups: new Set() },
      setShowQuestionDetails,
      setCollapsedGroups: jest.fn(),
      surveyFocus: undefined,
    }),
}))

jest.mock('./hook', () => ({
  useDragAndDrop: () => ({
    arrangement: null,
    activeDrag: null,
    handleDragStart: jest.fn(),
    handleDragOver: jest.fn(),
    handleDragEnd: jest.fn(),
    handleDragCancel: jest.fn(),
  }),
}))

jest.mock('component/shadcn/sidebar', () => ({
  useSidebar: () => ({ setOpenMobile: jest.fn() }),
}))

jest.mock('react-virtuoso', () => ({ Virtuoso: () => null }))

describe('SurveyStructurePanel header', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    showQuestionDetails = false
  })

  it('shows the counts as plain text, not as filter-like badges', () => {
    render(<SurveyStructurePanel />)

    const counts = screen.getByTestId('structure-counts')
    expect(counts).toHaveTextContent('3 groups')
    expect(counts).toHaveTextContent('9 questions')
    expect(counts.querySelector('button')).toBeNull()
    expect(counts.querySelector('[data-slot="badge"]')).toBeNull()
  })

  it('labels the details toggle and reflects its state', () => {
    render(<SurveyStructurePanel />)

    const toggle = screen.getByRole('button', { name: 'Show question details' })
    expect(toggle).toHaveAttribute('aria-pressed', 'false')

    fireEvent.click(toggle)
    expect(setShowQuestionDetails).toHaveBeenCalledWith(true)
  })

  it('names the toggle by its next action when details are shown', () => {
    showQuestionDetails = true
    render(<SurveyStructurePanel />)

    expect(
      screen.getByRole('button', { name: 'Hide question details' }),
    ).toHaveAttribute('aria-pressed', 'true')
  })
})

describe('SurveyStructurePanel add control', () => {
  it('offers an add control in the header', () => {
    render(<SurveyStructurePanel />)

    expect(
      screen.getByRole('button', { name: 'Add element' }),
    ).toBeInTheDocument()
  })
})

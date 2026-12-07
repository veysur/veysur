import { render, screen } from '@testing-library/react'
import { SurveySection, SurveyQuestion } from 'veysur-common'

import { QuestionItemView } from './QuestionItemView'

let surveyFocus: { entityType: string; id: string } | undefined

jest.mock('appAdmin/component/SurveyEditor', () => ({
  SURVEY_ENTITY_TYPE_ELEMENT: 'element',
  SURVEY_ENTITY_TYPE_CONTENT: 'content',
  useSurveyEditorFocus: () => ({ surveyFocus, setSurveyFocus: jest.fn() }),
  useSurveyEditorStore: (selector: (state: object) => unknown) =>
    selector({
      langEditing: 'en',
      langDefault: 'en',
      defaults: undefined,
      scrollToEntity: jest.fn(),
    }),
}))

jest.mock('./StructureRowMoveNav', () => ({
  StructureRowMoveNav: () => <div data-testid="row-move-nav" />,
}))

jest.mock('./SortableItem', () => ({
  SortableItem: ({ children }: { children: React.ReactNode }) => (
    <div className="group/row">{children}</div>
  ),
}))

const group = new SurveySection({ _id: 'S1', name: { en: 'Group' } })
const question = new SurveyQuestion({
  _id: 'Q1',
  type: 'text',
  text: { en: 'Question' },
})

describe('QuestionItemView drag handle', () => {
  beforeEach(() => {
    surveyFocus = undefined
  })

  it('shows the grip on hover, focus and touch devices only', () => {
    render(<QuestionItemView questionGroup={group} question={question} />)

    const handle = screen.getByTestId('element-drag-handle')
    expect(handle).toHaveClass(
      'opacity-0',
      'group-hover/row:opacity-100',
      'group-focus-within/row:opacity-100',
      '[@media(hover:none)]:opacity-100',
    )
  })

  it('keeps the grip visible on the focused row', () => {
    surveyFocus = { entityType: 'element', id: 'Q1' }
    render(<QuestionItemView questionGroup={group} question={question} />)

    expect(screen.getByTestId('element-drag-handle')).toHaveClass('opacity-100')
  })

  it('omits the grip in the drag overlay', () => {
    render(
      <QuestionItemView
        questionGroup={group}
        question={question}
        isDragOverlay
      />,
    )

    expect(screen.queryByTestId('element-drag-handle')).toBeNull()
  })
})

describe('QuestionItemView focused row', () => {
  beforeEach(() => {
    surveyFocus = undefined
  })

  it('tints and marks the focused row as current', () => {
    surveyFocus = { entityType: 'element', id: 'Q1' }
    render(<QuestionItemView questionGroup={group} question={question} />)

    const row = screen.getByTestId('structure-question-row')
    expect(row).toHaveClass('bg-editor-focus', 'border-primary', 'font-medium')
    expect(row).toHaveAttribute('aria-current', 'true')
  })

  it('leaves an unfocused row plain', () => {
    render(<QuestionItemView questionGroup={group} question={question} />)

    const row = screen.getByTestId('structure-question-row')
    expect(row).not.toHaveClass('bg-editor-focus')
    expect(row).not.toHaveAttribute('aria-current')
  })
})

describe('QuestionItemView text', () => {
  it('uses the available width and carries the full text as a tooltip', () => {
    render(<QuestionItemView questionGroup={group} question={question} />)

    const text = screen.getByText('Question')
    expect(text).toHaveClass('min-w-0', 'flex-1', 'truncate')
    expect(text).toHaveAttribute('title', 'Question')
    expect(text).not.toHaveClass('w-[10rem]')
  })
})

describe('QuestionItemView move buttons', () => {
  it('shows inline move buttons on the focused row', () => {
    surveyFocus = { entityType: 'element', id: 'Q1' }
    render(<QuestionItemView questionGroup={group} question={question} />)

    expect(screen.getByTestId('row-move-nav')).toBeInTheDocument()
  })

  it('omits them on an unfocused row', () => {
    surveyFocus = undefined
    render(<QuestionItemView questionGroup={group} question={question} />)

    expect(screen.queryByTestId('row-move-nav')).toBeNull()
  })
})

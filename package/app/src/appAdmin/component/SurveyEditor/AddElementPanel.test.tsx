import { render, screen, fireEvent } from '@testing-library/react'

import { AddElementPanel } from './AddElementPanel'
import { useSurveyEditorStore } from './hook/useSurveyEditorStore'

const mockOperations = {
  addQuestion: jest.fn(),
  addContent: jest.fn(),
  addSection: jest.fn(),
}

describe('AddElementPanel', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    useSurveyEditorStore.setState({
      operations: mockOperations as never,
      langDefault: 'en',
    })
  })

  const openPopover = () =>
    fireEvent.click(screen.getByTestId('add-element-trigger'))

  it('offers Question, Content and Group when a section is set', () => {
    render(<AddElementPanel sectionId="S001" prevElementId="Q001" />)
    openPopover()

    expect(screen.getByTestId('add-question-trigger')).toHaveTextContent(
      'Question',
    )
    expect(screen.getByTestId('add-content-trigger')).toHaveTextContent(
      'Content',
    )
    expect(screen.getByTestId('add-group-trigger')).toHaveTextContent('Group')
  })

  it('names where the new element goes', () => {
    render(<AddElementPanel sectionId="S001" prevElementId="Q001" />)
    openPopover()

    expect(screen.getByText('Add after the element above')).toBeInTheDocument()
  })

  it('only offers Group without a section', () => {
    render(<AddElementPanel />)
    openPopover()

    expect(screen.queryByTestId('add-question-trigger')).not.toBeInTheDocument()
    expect(screen.queryByTestId('add-content-trigger')).not.toBeInTheDocument()
    expect(screen.getByTestId('add-group-trigger')).toBeInTheDocument()
  })

  it('does not list content types directly in the popover', () => {
    render(<AddElementPanel sectionId="S001" prevElementId="Q001" />)
    openPopover()

    expect(screen.queryByText('Text content')).not.toBeInTheDocument()
    expect(screen.queryByText('Video (YouTube)')).not.toBeInTheDocument()
  })

  it('adds a content element via the content type modal', () => {
    render(<AddElementPanel sectionId="S001" prevElementId="Q001" />)

    openPopover()
    fireEvent.click(screen.getByTestId('add-content-trigger'))

    fireEvent.click(screen.getByText('Text content'))
    fireEvent.click(screen.getByRole('button', { name: 'Add content' }))

    expect(mockOperations.addContent).toHaveBeenCalledWith('S001', {
      type: 'contentText',
      afterId: 'Q001',
      lang: 'en',
    })
  })

  it('adds a group after the current one', () => {
    render(<AddElementPanel sectionId="S001" prevElementId="Q001" />)

    openPopover()
    fireEvent.click(screen.getByTestId('add-group-trigger'))

    expect(mockOperations.addSection).toHaveBeenCalledWith({
      afterId: 'S001',
    })
  })

  describe('compact line', () => {
    it('is thin, hidden until hover or focus, and faintly visible on touch', () => {
      render(<AddElementPanel sectionId="S001" prevElementId="Q001" />)

      expect(screen.getByTestId('add-element-panel')).toHaveClass('h-6')
      expect(screen.getByTestId('add-element-panel')).not.toHaveClass('my-10')
      const trigger = screen.getByTestId('add-element-trigger')
      expect(trigger).toHaveClass(
        'opacity-0',
        'group-hover/add:opacity-100',
        'group-focus-within/add:opacity-100',
        '[@media(hover:none)]:opacity-40',
      )
      expect(trigger).toHaveAccessibleName('Add element')
    })
  })

  describe('empty group', () => {
    it('shows a prominent button to add the first question', () => {
      render(<AddElementPanel sectionId="S001" />)

      expect(
        screen.getByRole('button', { name: /Add your first question/ }),
      ).toBeInTheDocument()
      expect(screen.getByTestId('add-element-panel')).not.toHaveClass('h-6')
    })
  })
})

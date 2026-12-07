import { fireEvent, render, screen } from '@testing-library/react'

import { useSurveyEditorStore } from 'appAdmin/component/SurveyEditor/hook/useSurveyEditorStore'

import { StructureAddMenu } from './StructureAddMenu'

const mockOperations = {
  addQuestion: jest.fn(),
  addContent: jest.fn(),
  addSection: jest.fn(),
}

beforeEach(() => {
  jest.clearAllMocks()
  useSurveyEditorStore.setState({
    operations: mockOperations as never,
    langDefault: 'en',
    survey: {
      elements: {
        getBySectionId: () => [{ _id: 'Q1' }, { _id: 'Q2' }],
      },
    } as never,
  })
})

describe('StructureAddMenu', () => {
  it('adds a content element at the end of the group, like the canvas does', () => {
    render(<StructureAddMenu sectionId="S1" variant="group" />)

    fireEvent.click(screen.getByTestId('structure-add-group-row'))
    fireEvent.click(screen.getByTestId('add-content-trigger'))
    fireEvent.click(screen.getByText('Text content'))
    fireEvent.click(screen.getByRole('button', { name: 'Add content' }))

    expect(mockOperations.addContent).toHaveBeenCalledWith('S1', {
      type: 'contentText',
      afterId: 'Q2',
      lang: 'en',
    })
  })

  it('only adds a group when nothing is focused', () => {
    render(<StructureAddMenu variant="header" />)

    fireEvent.click(screen.getByTestId('structure-add-header'))
    expect(screen.queryByTestId('add-question-trigger')).toBeNull()

    fireEvent.click(screen.getByTestId('add-group-trigger'))
    expect(mockOperations.addSection).toHaveBeenCalledWith({
      afterId: undefined,
    })
  })
})

import { fireEvent, render, screen } from '@testing-library/react'

import { QuestionTypeSelect } from './QuestionTypeSelect'

jest.mock('../SurveyEditor/QuestionTypeModal', () => ({
  QuestionTypeModal: ({
    onConfirm,
  }: {
    onConfirm: (config: object) => void
  }) => (
    <button
      onClick={() =>
        onConfirm({
          type: 'dropdown',
          attributes: { choiceMinMax: { min: 0, max: 1 } },
        })
      }
    >
      confirm
    </button>
  ),
}))

const updateQuestion = jest.fn()
jest.mock('../SurveyEditor/hook/useSurveyEditorStore', () => ({
  useSurveyEditorStore: (selector: (state: object) => unknown) =>
    selector({ operations: { updateQuestion } }),
}))

jest.mock('../SurveyEditor/hook/useStructuralChangeGuard', () => ({
  useStructuralChangeGuard: () => ({
    guardQuestionTypeChange: (_id: string, _type: string, commit: () => void) =>
      commit(),
    dialogState: { open: false, message: '', onConfirm: jest.fn() },
    closeDialog: jest.fn(),
  }),
}))

describe('QuestionTypeSelect', () => {
  it('reads as an editable control that opens a dialog', () => {
    render(
      <QuestionTypeSelect
        config={{ name: 'Type' } as never}
        isValid
        errors={{}}
        value="text"
        onChange={jest.fn()}
        entity={{ _id: 'Q1' } as never}
        hasDefaults={false}
        defaultValue={undefined}
      />,
    )

    const button = screen.getByRole('button', { name: /Text/ })
    expect(button).toHaveAttribute('aria-haspopup', 'dialog')
    expect(button.querySelector('.lucide-chevrons-up-down')).not.toBeNull()
  })

  it('saves a new selection rule with the type change', () => {
    render(
      <QuestionTypeSelect
        config={{ name: 'Type' } as never}
        isValid
        errors={{}}
        value="checkbox"
        onChange={jest.fn()}
        entity={{ _id: 'Q1', attributes: { other: true } } as never}
        hasDefaults={false}
        defaultValue={undefined}
      />,
    )

    fireEvent.click(screen.getByText('confirm'))

    expect(updateQuestion).toHaveBeenCalledWith('Q1', {
      type: 'dropdown',
      attributes: { choiceMinMax: { min: 0, max: 1 } },
    })
  })
})

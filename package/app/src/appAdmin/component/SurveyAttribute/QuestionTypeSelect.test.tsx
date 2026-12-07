import { render, screen } from '@testing-library/react'

import { QuestionTypeSelect } from './QuestionTypeSelect'

jest.mock('../SurveyEditor/QuestionTypeModal', () => ({
  QuestionTypeModal: () => null,
}))

jest.mock('../SurveyEditor/hook/useStructuralChangeGuard', () => ({
  useStructuralChangeGuard: () => ({
    guardQuestionTypeChange: jest.fn(),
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
})

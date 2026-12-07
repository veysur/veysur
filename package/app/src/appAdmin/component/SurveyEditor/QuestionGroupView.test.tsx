import { render, screen } from '@testing-library/react'
import { SurveySection } from 'veysur-common'

import { QuestionGroupView } from './QuestionGroupView'

jest.mock('./hook', () => ({
  useSurveyEditorStore: (selector: (state: object) => unknown) =>
    selector({ operations: {}, langEditing: 'en', langDefault: 'en' }),
  useSurveyEditorFocus: () => ({
    surveyFocus: undefined,
    setSurveyFocus: jest.fn(),
  }),
  useConditionValidity: () => ({
    isValid: true,
    invalidReferencingConditions: [],
  }),
  useElementMove: () => ({
    moveUp: jest.fn(),
    moveDown: jest.fn(),
    announcement: '',
    dialogState: { open: false, message: '', onConfirm: jest.fn() },
    closeDialog: jest.fn(),
  }),
  useStructuralChangeGuard: () => ({
    guardQuestionGroupMove: jest.fn(),
    dialogState: { open: false, message: '', onConfirm: jest.fn() },
    closeDialog: jest.fn(),
  }),
  useTextExpressionVariablePicker: () => ({
    variablePickerGroups: [],
    validate: () => [],
  }),
  useSurveyContentFormat: () => ({ format: 'html' }),
}))

jest.mock('./validation', () => ({
  useSurveyEditorValidation: () => ({ getFieldError: () => undefined }),
}))

jest.mock('appAdmin/component/ContentEditor', () => ({
  ContentEditor: ({ value }: { value: string }) => <span>{value}</span>,
}))

describe('QuestionGroupView', () => {
  it('styles the group heading as a section header, not small grey text', () => {
    const group = new SurveySection({
      _id: 'S001',
      name: { en: 'The course' },
    })
    render(<QuestionGroupView group={group} index={0} isLast={false} />)

    const heading = screen.getByTestId('question-group-heading')
    expect(heading).toHaveTextContent('The course')
    expect(heading).toHaveClass('text-lg', 'font-semibold', 'text-foreground')
    expect(heading).not.toHaveClass('text-xs')
    expect(heading).not.toHaveClass('text-muted-foreground')
  })
})

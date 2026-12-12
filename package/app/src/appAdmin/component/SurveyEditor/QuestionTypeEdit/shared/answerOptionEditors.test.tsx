import { render, screen, fireEvent, act } from '@testing-library/react'
import '@testing-library/jest-dom'
import { SurveyStructuralChangeImpact } from 'veysur-common'

import { useSurveyEditorStore } from 'appAdmin/component/SurveyEditor/hook/useSurveyEditorStore'
import type { QuestionTypeProps } from 'component/SurveyQuestionType/QuestionTypeProps'

import { MultipleChoiceImageEdit } from '../MultipleChoiceImageEdit/MultipleChoiceImageEdit'
import { MultipleChoiceTextEdit } from '../MultipleChoiceTextEdit/MultipleChoiceTextEdit'
import { RankingEdit } from '../RankingEdit/RankingEdit'

type LabelHandler = (
  questionId: string,
  answerOptionId: string,
  text: string,
  lang: string,
) => void

type DeleteHandler = (questionId: string, answerOptionId: string) => void

jest.mock('appAdmin/component/ContentEditor', () => ({
  ContentEditor: ({
    value,
    onChange,
  }: {
    value: string
    onChange: (text: string) => void
  }) => (
    <input
      aria-label="Label"
      value={value}
      onChange={(e) => onChange(e.target.value)}
    />
  ),
}))

jest.mock('../MultipleChoiceImageEdit/ImageAnswerOption', () => ({
  ImageAnswerOption: ({
    onDelete,
    onUpdateLabel,
  }: {
    onDelete: DeleteHandler
    onUpdateLabel: LabelHandler
  }) => (
    <>
      <input
        aria-label="Label"
        defaultValue="Apple"
        onChange={(e) => onUpdateLabel('q1', 'a1', e.target.value, 'fra')}
      />
      <button onClick={() => onDelete('q1', 'a1')}>Delete option</button>
    </>
  ),
}))

jest.mock('@/component/DialogConfirmClickable', () => ({
  ...jest.requireActual('@/component/DialogConfirmClickable'),
  DialogConfirmClickable: ({
    confirmAction,
  }: {
    confirmAction: () => void
  }) => <button onClick={confirmAction}>Delete option</button>,
}))

jest.mock(
  'appAdmin/component/SurveyEditor/hook/useLabelExpressionErrors',
  () => ({ useLabelExpressionErrors: () => () => [] }),
)

jest.mock('appAdmin/hook', () => ({
  useAuth: () => ({ auth: null }),
  useProjectDomain: () => ({ _id: 'p1' }),
}))

const deleteAnswerOption = jest.fn()
const clearValidationError = jest.fn()

function buildQuestion(
  attributes: Record<string, unknown> = {},
): QuestionTypeProps['question'] {
  const option = {
    _id: 'a1',
    code: 'A001',
    label: { getLang: () => 'Apple' },
  }
  const answerOptions = Object.assign([option], { getById: () => option })
  return {
    _id: 'q1',
    code: 'Q001',
    attributes,
    answerOptions,
  } as unknown as QuestionTypeProps['question']
}

function mockImpact(impacted: boolean) {
  jest
    .spyOn(SurveyStructuralChangeImpact, 'checkAnswerOptionRemoval')
    .mockReturnValue({
      impacted,
      affectedConditions: impacted ? [{ condition: 'Q001.A001' } as never] : [],
    })
}

describe.each([
  ['multiple choice text', MultipleChoiceTextEdit],
  ['ranking', RankingEdit],
  ['image select', MultipleChoiceImageEdit],
])('%s answer options', (_name, Editor) => {
  const renderEditor = (attributes?: Record<string, unknown>) =>
    render(
      <Editor
        question={buildQuestion(attributes)}
        lang="fra"
        langDefault="eng"
      />,
    )

  beforeEach(() => {
    jest.clearAllMocks()
    useSurveyEditorStore.setState({
      survey: { _id: 's1', elements: { questionList: () => [] } } as never,
      operations: {
        deleteAnswerOption,
        updateAnswerOptionLabel: jest.fn(),
      } as never,
      clearValidationError,
      langEditing: 'fra',
      langDefault: 'eng',
    })
  })

  afterEach(() => jest.restoreAllMocks())

  test('deletes straight away when no condition uses the option', () => {
    mockImpact(false)
    renderEditor()

    fireEvent.click(screen.getByRole('button', { name: 'Delete option' }))

    expect(deleteAnswerOption).toHaveBeenCalledWith('q1', 'a1')
  })

  test('asks before deleting an option used in a condition', () => {
    mockImpact(true)
    renderEditor()

    fireEvent.click(screen.getByRole('button', { name: 'Delete option' }))
    expect(deleteAnswerOption).not.toHaveBeenCalled()

    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Delete anyway' }))
    })
    expect(deleteAnswerOption).toHaveBeenCalledWith('q1', 'a1')
  })

  test('clears the error when a translation is emptied', () => {
    renderEditor()

    fireEvent.change(screen.getByLabelText('Label'), { target: { value: '' } })

    expect(clearValidationError).toHaveBeenCalledWith(
      'answerOption',
      'a1',
      'label.fra',
    )
  })
})

describe('"Other (free text)" row', () => {
  const question = buildQuestion({ choiceOther: true })

  test('is shown for multiple choice', () => {
    render(
      <MultipleChoiceTextEdit
        question={question}
        lang="eng"
        langDefault="eng"
      />,
    )

    expect(screen.getByText('Other (free text)')).toBeInTheDocument()
  })

  test('is not shown for ranking', () => {
    render(<RankingEdit question={question} lang="eng" langDefault="eng" />)

    expect(screen.queryByText('Other (free text)')).not.toBeInTheDocument()
  })
})

import { fireEvent, render, screen } from '@testing-library/react'
import {
  L10n,
  QUESTION_TYPE_POINT_5,
  QUESTION_TYPE_STAR_RATING,
  SurveyQuestion,
} from 'veysur-common'

import { useSurveyEditorStore } from 'appAdmin/component/SurveyEditor/hook/useSurveyEditorStore'

import { PointScaleInlineEdit } from './PointScaleInlineEdit'

jest.mock('appAdmin/component/ContentEditor', () => ({
  ContentEditor: ({
    value,
    placeholder,
    onChange,
  }: {
    value: string
    placeholder: string
    onChange: (text: string) => void
  }) => (
    <input
      aria-label={placeholder}
      value={value}
      onChange={(e) => onChange(e.target.value)}
    />
  ),
}))

jest.mock(
  'appAdmin/component/SurveyEditor/hook/useLabelExpressionErrors',
  () => ({
    useLabelExpressionErrors: () => () => [],
  }),
)

const updateAnswerOptionLabel = jest.fn()

const buildQuestion = (type: string, labels: string[]) =>
  new SurveyQuestion({
    _id: 'Q1',
    type,
    answerOptions: labels.map((label, index) => ({
      _id: `A${index}`,
      code: `A${index}`,
      label: new L10n({ en: label }),
    })),
  })

const renderEdit = (question: SurveyQuestion) =>
  render(
    <PointScaleInlineEdit question={question} lang="en" langDefault="en" />,
  )

beforeEach(() => {
  jest.clearAllMocks()
  useSurveyEditorStore.setState({
    langEditing: 'en',
    operations: { updateAnswerOptionLabel } as never,
  })
})

describe('PointScaleInlineEdit', () => {
  const fivePoints = ['Poor', '', '', '', 'Great']

  it('shows the real scale with only the two end labels editable', () => {
    renderEdit(buildQuestion(QUESTION_TYPE_POINT_5, fivePoints))

    expect(screen.getAllByRole('radio')).toHaveLength(5)
    expect(screen.getAllByLabelText('Optional label')).toHaveLength(2)
    expect(screen.getByTestId('point-scale-end-labels')).toBeInTheDocument()
    expect(screen.queryByText(/^Point \d/)).toBeNull()
  })

  it('shows stars for a star rating', () => {
    renderEdit(buildQuestion(QUESTION_TYPE_STAR_RATING, fivePoints))

    expect(screen.getByRole('radiogroup')).toHaveAccessibleName('Star rating')
    expect(screen.getAllByLabelText('Optional label')).toHaveLength(2)
  })

  it('sends the same label update as the old form', () => {
    renderEdit(buildQuestion(QUESTION_TYPE_POINT_5, fivePoints))

    fireEvent.change(screen.getAllByLabelText('Optional label')[1], {
      target: { value: 'Excellent' },
    })

    expect(updateAnswerOptionLabel).toHaveBeenCalledWith(
      'Q1',
      'A4',
      'Excellent',
      'en',
      'en',
    )
  })

  it('opens a slot for every point on request', () => {
    renderEdit(buildQuestion(QUESTION_TYPE_POINT_5, fivePoints))

    fireEvent.click(screen.getByRole('button', { name: 'Label every point' }))

    expect(screen.getAllByLabelText('Optional label')).toHaveLength(5)
    expect(screen.getByTestId('point-scale-all-labels')).toBeInTheDocument()
  })

  it('starts with every slot open when a middle point already has a label', () => {
    renderEdit(
      buildQuestion(QUESTION_TYPE_POINT_5, ['Poor', '', 'OK', '', 'Great']),
    )

    expect(screen.getAllByLabelText('Optional label')).toHaveLength(5)
    expect(
      screen.getByRole('button', { name: 'Label only the ends' }),
    ).toBeInTheDocument()
  })
})

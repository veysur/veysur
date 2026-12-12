import React, { useState } from 'react'

import {
  QUESTION_TYPE_POINT_5,
  QUESTION_TYPE_POINT_10,
  QUESTION_TYPE_STAR_RATING,
} from 'veysur-common'

import { ContentEditor } from 'appAdmin/component/ContentEditor'
import { FieldError } from 'component/Form'
import { Button } from 'component/shadcn/button'
import { QuestionTypeProps } from 'component/SurveyQuestionType/QuestionTypeProps'
import { MultipleChoicePointScale } from 'component/SurveyQuestionType/MultipleChoice/MultipleChoicePointScale'
import { MultipleChoiceStarRating } from 'component/SurveyQuestionType/MultipleChoice/MultipleChoiceStarRating'
import {
  POINT_SCALE_LAYOUT,
  getSpreadColumn,
  spreadColumnStyle,
} from 'component/SurveyQuestionType/MultipleChoice/ratingScaleLabels'
import { useSurveyEditorStore } from 'appAdmin/component/SurveyEditor'
import { useLabelExpressionErrors } from 'appAdmin/component/SurveyEditor/hook/useLabelExpressionErrors'

import { usePointScaleLabelHandler } from './usePointScaleLabelHandler'

interface LabelSlotProps {
  label: string
  errors: string[]
  placeholder: string
  align: 'left' | 'center' | 'right'
  onChange: (text: string) => void
}

const ALIGN_CLASS = {
  left: 'text-left',
  center: 'text-center',
  right: 'text-right',
}

const LabelSlot: React.FC<LabelSlotProps> = ({
  label,
  errors,
  placeholder,
  align,
  onChange,
}) => (
  <div className={`min-w-0 text-xs ${ALIGN_CLASS[align]}`}>
    <ContentEditor
      value={label}
      variant="inline"
      placeholder={placeholder}
      withToolbar={false}
      onChange={onChange}
    />
    <FieldError errors={errors} />
  </div>
)

/**
 * Edits a star / 5-point / 10-point question where it is shown: the real scale
 * (the same component participants answer with) and the labels as editable text
 * where they appear above it. By default only the two ends are editable, which is
 * what most scales use; "Label every point" opens a slot above each point, and is
 * on from the start when a middle point already has a label.
 * Edits go through the same `updateAnswerOptionLabel` operation as the old
 * row-per-point form, so the patches are unchanged.
 */
export const PointScaleInlineEdit: React.FC<QuestionTypeProps> = (props) => {
  const { question, lang, langDefault } = props
  const handleUpdateText = usePointScaleLabelHandler(question._id, langDefault)
  const langEditing = useSurveyEditorStore((state) => state.langEditing)
  const getLabelExpressionErrors = useLabelExpressionErrors(question)

  const answerOptions = question.answerOptions || []
  const labelOf = (index: number) =>
    answerOptions[index]?.label.getLang(lang, langDefault) ?? ''
  const hasMiddleLabel = answerOptions.some(
    (_option, index) =>
      index > 0 && index < answerOptions.length - 1 && labelOf(index) !== '',
  )
  const [labelEveryPoint, setLabelEveryPoint] = useState(hasMiddleLabel)

  const renderSlot = (index: number, align: LabelSlotProps['align']) => {
    const option = answerOptions[index]
    if (!option) return null
    return (
      <LabelSlot
        key={option._id}
        label={labelOf(index)}
        placeholder="Optional label"
        align={align}
        errors={getLabelExpressionErrors(
          option.label.getLang(langEditing, langDefault),
        )}
        onChange={(text) => handleUpdateText(option._id, text)}
      />
    )
  }

  const lastIndex = answerOptions.length - 1
  const isStar = question.type === QUESTION_TYPE_STAR_RATING
  const pointCount = answerOptions.length
  const layoutKey =
    question.type === QUESTION_TYPE_POINT_10
      ? QUESTION_TYPE_POINT_10
      : question.type === QUESTION_TYPE_POINT_5
        ? QUESTION_TYPE_POINT_5
        : QUESTION_TYPE_STAR_RATING
  const { columnWidth, gapClassName, rowMaxWidthClassName } =
    POINT_SCALE_LAYOUT[layoutKey]

  return (
    <div
      className="point-scale-inline-edit"
      data-testid="point-scale-inline-edit"
    >
      {/* End labels only: sized to the scale, so they sit above its ends */}
      <div
        className={`flex flex-col gap-2 ${labelEveryPoint ? '' : rowMaxWidthClassName}`}
      >
        {labelEveryPoint ? (
          <div
            className={`flex flex-nowrap items-end ${gapClassName}`}
            data-testid="point-scale-all-labels"
          >
            {answerOptions.map((option, index) => {
              const column = getSpreadColumn(index, answerOptions.length)
              return (
                <div
                  key={option._id}
                  className="min-w-0"
                  style={spreadColumnStyle(column, columnWidth)}
                >
                  {renderSlot(index, column.align)}
                </div>
              )
            })}
          </div>
        ) : (
          <div
            className="flex items-end justify-between gap-4"
            data-testid="point-scale-end-labels"
          >
            <div className="min-w-0 flex-1">{renderSlot(0, 'left')}</div>
            <div className="min-w-0 flex-1">
              {renderSlot(lastIndex, 'right')}
            </div>
          </div>
        )}

        {isStar ? (
          <MultipleChoiceStarRating
            {...props}
            hideLabels
            spreadPoints={labelEveryPoint}
          />
        ) : (
          <MultipleChoicePointScale
            {...props}
            pointCount={pointCount}
            hideLabels
            spreadPoints={labelEveryPoint}
          />
        )}
      </div>

      <Button
        type="button"
        variant="link"
        size="sm"
        className="mt-3 h-auto p-0 text-xs"
        aria-pressed={labelEveryPoint}
        onClick={() => setLabelEveryPoint((current) => !current)}
      >
        {labelEveryPoint ? 'Label only the ends' : 'Label every point'}
      </Button>
    </div>
  )
}

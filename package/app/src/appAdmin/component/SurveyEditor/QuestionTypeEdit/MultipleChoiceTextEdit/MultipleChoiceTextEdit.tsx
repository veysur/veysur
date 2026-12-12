import React from 'react'

import type { QuestionTypeProps } from 'component/SurveyQuestionType/QuestionTypeProps'

import { TextAnswerOptionList } from '../shared/TextAnswerOptionList'

const MultipleChoiceTextEditComponent: React.FC<QuestionTypeProps> = (
  props,
) => (
  <TextAnswerOptionList
    {...props}
    showOther={Boolean(props.question?.attributes?.choiceOther)}
  />
)

export const MultipleChoiceTextEdit = React.memo(
  MultipleChoiceTextEditComponent,
  (prev, next) => {
    return (
      prev.question._id === next.question._id &&
      prev.question === next.question &&
      prev.lang === next.lang &&
      prev.langDefault === next.langDefault
    )
  },
)

MultipleChoiceTextEdit.displayName = 'MultipleChoiceTextEdit'

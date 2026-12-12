import React from 'react'

import type { QuestionTypeProps } from 'component/SurveyQuestionType/QuestionTypeProps'

import { TextAnswerOptionList } from '../shared/TextAnswerOptionList'

const RankingEditComponent: React.FC<QuestionTypeProps> = (props) => (
  <TextAnswerOptionList {...props} />
)

export const RankingEdit = React.memo(RankingEditComponent, (prev, next) => {
  return (
    prev.question._id === next.question._id &&
    prev.question === next.question &&
    prev.lang === next.lang &&
    prev.langDefault === next.langDefault
  )
})

RankingEdit.displayName = 'RankingEdit'

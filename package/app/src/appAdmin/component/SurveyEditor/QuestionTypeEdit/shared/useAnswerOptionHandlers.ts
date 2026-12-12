import { useCallback } from 'react'
import { schemaManager } from 'veysur-common'
import type { SurveyQuestion } from 'veysur-common'

import { useSurveyEditorStore } from 'appAdmin/component/SurveyEditor/hook/useSurveyEditorStore'
import { useStructuralChangeGuard } from 'appAdmin/component/SurveyEditor/hook/useStructuralChangeGuard'
import { useDebouncedValidation } from 'appAdmin/component/SurveyEditor/validation'

const answerOptionSchema = schemaManager.getSchema('surveyAnswerOption')

/** Label editing and deletion shared by the answer option editors. */
export function useAnswerOptionHandlers(
  question: SurveyQuestion,
  langDefault: string,
) {
  const updateAnswerOptionLabel = useSurveyEditorStore(
    (state) => state.operations?.updateAnswerOptionLabel,
  )
  const deleteAnswerOption = useSurveyEditorStore(
    (state) => state.operations?.deleteAnswerOption,
  )
  const clearValidationError = useSurveyEditorStore(
    (state) => state.clearValidationError,
  )
  const { debouncedValidateField } = useDebouncedValidation()
  const { guardAnswerOptionRemoval, dialogState, closeDialog } =
    useStructuralChangeGuard()

  const handleUpdateLabel = useCallback(
    (
      questionId: string,
      answerOptionId: string,
      text: string,
      lang: string,
    ) => {
      updateAnswerOptionLabel?.(
        questionId,
        answerOptionId,
        text,
        lang,
        langDefault,
      )

      // An empty translation falls back to the default text, which is
      // validated on its own field.
      if (text === '' && lang !== langDefault) {
        clearValidationError('answerOption', answerOptionId, `label.${lang}`)
      } else {
        debouncedValidateField(
          answerOptionSchema,
          `label.${lang}`,
          text,
          'answerOption',
          answerOptionId,
          `label.${lang}`,
        )
      }
    },
    [
      updateAnswerOptionLabel,
      debouncedValidateField,
      clearValidationError,
      langDefault,
    ],
  )

  const handleDeleteAnswerOption = useCallback(
    (questionId: string, answerOptionId: string) => {
      const answerOptionCode = question.answerOptions?.find(
        (option) => option._id === answerOptionId,
      )?.code
      const commit = () => deleteAnswerOption?.(questionId, answerOptionId)
      if (answerOptionCode) {
        guardAnswerOptionRemoval(questionId, answerOptionCode, commit)
      } else {
        commit()
      }
    },
    [deleteAnswerOption, guardAnswerOptionRemoval, question.answerOptions],
  )

  return {
    handleUpdateLabel,
    handleDeleteAnswerOption,
    dialogState,
    closeDialog,
  }
}

import { useCallback } from 'react'
import { Survey, SurveyAttributes } from 'veysur-common'

import { useSurveyEditorStore } from './useSurveyEditorStore'

export interface AddElementTarget {
  /** Group to add into. Without it only a group can be added. */
  sectionId?: string
  /** Insert after this element. */
  prevElementId?: string
  /** Insert after the group's last element, resolved when the action runs. */
  appendToGroup?: boolean
}

function lastElementId(
  survey: Survey | undefined,
  sectionId: string | undefined,
): string | undefined {
  if (!survey || !sectionId) return undefined
  const elements = survey.elements.getBySectionId(sectionId)
  return elements[elements.length - 1]?._id
}

/**
 * The one way to add a question, content element or group, shared by the canvas
 * insertion line and the Structure panel so both call the same operations.
 */
export function useAddElement({
  sectionId,
  prevElementId,
  appendToGroup = false,
}: AddElementTarget) {
  const operations = useSurveyEditorStore((state) => state.operations)
  const langDefault = useSurveyEditorStore((state) => state.langDefault)

  const resolveAfterId = useCallback(
    () =>
      appendToGroup
        ? lastElementId(useSurveyEditorStore.getState().survey, sectionId)
        : prevElementId,
    [appendToGroup, sectionId, prevElementId],
  )

  const addQuestion = useCallback(
    (config: { type: string; attributes?: SurveyAttributes }) => {
      if (!sectionId) return
      operations?.addQuestion(sectionId, {
        afterId: resolveAfterId(),
        type: config.type,
        attributes: config.attributes,
        lang: langDefault,
      })
    },
    [operations, sectionId, resolveAfterId, langDefault],
  )

  const addContent = useCallback(
    (config: { type: string }) => {
      if (!sectionId) return
      operations?.addContent(sectionId, {
        type: config.type,
        afterId: resolveAfterId(),
        lang: langDefault,
      })
    },
    [operations, sectionId, resolveAfterId, langDefault],
  )

  const addGroup = useCallback(() => {
    operations?.addSection({ afterId: sectionId })
  }, [operations, sectionId])

  return { addQuestion, addContent, addGroup }
}

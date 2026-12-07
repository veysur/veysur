import { useCallback, useState } from 'react'
import { Survey } from 'veysur-common'

import {
  SURVEY_ENTITY_TYPE_CONTENT,
  SURVEY_ENTITY_TYPE_ELEMENT,
  SURVEY_ENTITY_TYPE_SECTION,
} from '../constant'
import { useStructuralChangeGuard } from './useStructuralChangeGuard'
import { useSurveyEditorStore } from './useSurveyEditorStore'

export type MoveKind = 'question' | 'content' | 'group'

const ENTITY_TYPE: Record<MoveKind, string> = {
  question: SURVEY_ENTITY_TYPE_ELEMENT,
  content: SURVEY_ENTITY_TYPE_CONTENT,
  group: SURVEY_ENTITY_TYPE_SECTION,
}

interface Position {
  index: number
  count: number
}

/** Position among the survey's groups, or among all elements in survey order. */
function getPosition(
  survey: Survey | undefined,
  kind: MoveKind,
  id: string,
): Position | undefined {
  if (!survey) return undefined
  const ids =
    kind === 'group'
      ? survey.sections.groups().map((g) => g._id)
      : survey.elementIds
  const index = ids.indexOf(id)
  return index < 0 ? undefined : { index, count: ids.length }
}

/**
 * Where an element sits, as a primitive so the subscriber re-renders only
 * when that changes. Pass `enabled: false` for rows that do not need it.
 */
export function useElementPosition(
  kind: MoveKind,
  id: string,
  enabled = true,
): { canMoveUp: boolean; canMoveDown: boolean } {
  const key = useSurveyEditorStore((state) => {
    if (!enabled) return ''
    const position = getPosition(state.survey, kind, id)
    return position ? `${position.index}/${position.count}` : ''
  })
  if (!key) return { canMoveUp: false, canMoveDown: false }
  const [index, count] = key.split('/').map(Number)
  return { canMoveUp: index > 0, canMoveDown: index < count - 1 }
}

/**
 * Move an element up or down one place, guarded against breaking conditions.
 * Shared by the canvas cards and the Structure panel rows so both call the same
 * operations. After a move the element is scrolled back into view and the new
 * position is announced, so repeated moves never lose it.
 */
export function useElementMove(kind: MoveKind, id: string) {
  const operations = useSurveyEditorStore((state) => state.operations)
  const [announcement, setAnnouncement] = useState('')
  const {
    guardQuestionMoveUp,
    guardQuestionMoveDown,
    guardQuestionGroupMove,
    dialogState,
    closeDialog,
  } = useStructuralChangeGuard()

  const followMove = useCallback(() => {
    const { survey, defaults, scrollToEntity } = useSurveyEditorStore.getState()
    const position = getPosition(survey, kind, id)
    if (!survey || !position) return
    setAnnouncement(
      `Moved to position ${position.index + 1} of ${position.count}`,
    )
    requestAnimationFrame(() =>
      scrollToEntity(
        ENTITY_TYPE[kind],
        id,
        survey,
        survey.getPresentation(defaults),
      ),
    )
  }, [kind, id])

  const move = useCallback(
    (direction: -1 | 1) => {
      const commit = (run: () => void) => () => {
        run()
        followMove()
      }
      const position = getPosition(
        useSurveyEditorStore.getState().survey,
        kind,
        id,
      )
      if (kind === 'group') {
        if (!position) return
        const target = position.index + direction
        guardQuestionGroupMove(
          id,
          target,
          commit(() => operations?.moveSection?.(id, target)),
        )
        return
      }
      const [guard, run] =
        kind === 'question'
          ? direction < 0
            ? [guardQuestionMoveUp, () => operations?.moveQuestionUp?.(id)]
            : [guardQuestionMoveDown, () => operations?.moveQuestionDown?.(id)]
          : direction < 0
            ? [guardQuestionMoveUp, () => operations?.moveContentUp?.(id)]
            : [guardQuestionMoveDown, () => operations?.moveContentDown?.(id)]
      guard(id, commit(run))
    },
    [
      kind,
      id,
      operations,
      followMove,
      guardQuestionMoveUp,
      guardQuestionMoveDown,
      guardQuestionGroupMove,
    ],
  )

  const moveUp = useCallback(() => move(-1), [move])
  const moveDown = useCallback(() => move(1), [move])

  return { moveUp, moveDown, announcement, dialogState, closeDialog }
}

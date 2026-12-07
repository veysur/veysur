import { useEffect } from 'react'
import { SurveyElementBase } from 'veysur-common'

import { SurveyFocus } from 'appAdmin/component/SurveyEditor'
import {
  SURVEY_ENTITY_TYPE_CONTENT,
  SURVEY_ENTITY_TYPE_ELEMENT,
  SURVEY_ENTITY_TYPE_SECTION,
} from 'appAdmin/component/SurveyEditor'

export const STRUCTURE_ROW_ID_ATTRIBUTE = 'data-structure-row-id'

interface RevealOptions {
  surveyFocus: SurveyFocus
  elements: readonly SurveyElementBase[]
  collapsedGroups: ReadonlySet<string>
  setCollapsedGroups: (groups: Set<string>) => void
  /** Group ids in panel order, used to bring an unmounted (virtualised) group into view. */
  groupOrder: readonly string[]
  scrollToGroupIndex: (index: number) => void
}

/** The group a focus target lives in, or undefined for the title, welcome and thank-you rows. */
function focusedGroupId(
  focus: SurveyFocus,
  elements: readonly SurveyElementBase[],
): string | undefined {
  if (!focus?.id) return undefined
  if (focus.entityType === SURVEY_ENTITY_TYPE_SECTION) return focus.id
  if (
    focus.entityType === SURVEY_ENTITY_TYPE_ELEMENT ||
    focus.entityType === SURVEY_ENTITY_TYPE_CONTENT
  ) {
    return elements.find((el) => el._id === focus.id)?.sectionId ?? undefined
  }
  return undefined
}

/**
 * Keeps the focused row visible in the Structure panel when focus moves from the
 * canvas: expands its group if collapsed, then scrolls the row into view
 * (`block: 'nearest'`, so a row already in view does not move).
 */
export function useRevealFocusedRow({
  surveyFocus,
  elements,
  collapsedGroups,
  setCollapsedGroups,
  groupOrder,
  scrollToGroupIndex,
}: RevealOptions): void {
  const groupId = focusedGroupId(surveyFocus, elements)
  const isElement =
    groupId && surveyFocus?.entityType !== SURVEY_ENTITY_TYPE_SECTION
  const mustExpand = Boolean(isElement && collapsedGroups.has(groupId))
  const focusId = surveyFocus?.id

  useEffect(() => {
    if (mustExpand && groupId) {
      const next = new Set(collapsedGroups)
      next.delete(groupId)
      setCollapsedGroups(next)
      return
    }
    if (typeof document === 'undefined') return

    const findRow = () =>
      focusId
        ? document.querySelector(
            `[${STRUCTURE_ROW_ID_ATTRIBUTE}="${CSS.escape(focusId)}"]`,
          )
        : document.querySelector('li[aria-current="true"]')
    const row = findRow()
    if (row) {
      row.scrollIntoView({ block: 'nearest' })
      return
    }
    // Not mounted: the group is outside the virtualised window.
    const index = groupId ? groupOrder.indexOf(groupId) : -1
    if (index >= 0) scrollToGroupIndex(index)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reveal only when focus (or the need to expand) changes
  }, [focusId, surveyFocus?.entityType, mustExpand])
}

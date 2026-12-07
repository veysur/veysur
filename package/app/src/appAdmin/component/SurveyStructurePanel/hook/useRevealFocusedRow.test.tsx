import { renderHook } from '@testing-library/react'
import { SurveyQuestion } from 'veysur-common'

import { useRevealFocusedRow } from './useRevealFocusedRow'

jest.mock('appAdmin/component/SurveyEditor', () => ({
  SURVEY_ENTITY_TYPE_ELEMENT: 'element',
  SURVEY_ENTITY_TYPE_CONTENT: 'content',
  SURVEY_ENTITY_TYPE_SECTION: 'section',
}))

const question = new SurveyQuestion({
  _id: 'Q1',
  type: 'text',
  sectionId: 'S1',
})

function setup(collapsed: string[], focusId = 'Q1') {
  const setCollapsedGroups = jest.fn()
  const scrollToGroupIndex = jest.fn()
  renderHook(() =>
    useRevealFocusedRow({
      surveyFocus: { entityType: 'element' as never, id: focusId },
      elements: [question],
      collapsedGroups: new Set(collapsed),
      setCollapsedGroups,
      groupOrder: ['S0', 'S1'],
      scrollToGroupIndex,
    }),
  )
  return { setCollapsedGroups, scrollToGroupIndex }
}

describe('useRevealFocusedRow', () => {
  afterEach(() => {
    document.body.innerHTML = ''
  })

  it('expands a collapsed group holding the focused element', () => {
    const { setCollapsedGroups } = setup(['S1', 'S0'])

    expect(setCollapsedGroups).toHaveBeenCalledTimes(1)
    expect([...setCollapsedGroups.mock.calls[0][0]]).toEqual(['S0'])
  })

  it('scrolls a mounted row into view with block nearest', () => {
    const row = document.createElement('li')
    row.setAttribute('data-structure-row-id', 'Q1')
    row.scrollIntoView = jest.fn()
    document.body.appendChild(row)

    setup([])

    expect(row.scrollIntoView).toHaveBeenCalledWith({ block: 'nearest' })
  })

  it('asks the list to bring an unmounted group into view', () => {
    const { scrollToGroupIndex } = setup([])

    expect(scrollToGroupIndex).toHaveBeenCalledWith(1)
  })
})

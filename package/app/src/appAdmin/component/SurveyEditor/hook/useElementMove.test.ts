import { act, renderHook } from '@testing-library/react'
import { SettingSurvey, Survey } from 'veysur-common'

import { useElementMove, useElementPosition } from './useElementMove'
import { useSurveyEditorStore } from './useSurveyEditorStore'

const survey = new Survey({
  _id: 'SV1',
  sectionIds: ['S1', 'S2'],
  sections: [
    { _id: 'S1', name: { en: 'One' } },
    { _id: 'S2', name: { en: 'Two' } },
  ],
  elementIds: ['Q1', 'Q2', 'Q3'],
  elements: [
    { _id: 'Q1', sectionId: 'S1', type: 'text', code: 'Q1' },
    { _id: 'Q2', sectionId: 'S1', type: 'text', code: 'Q2' },
    { _id: 'Q3', sectionId: 'S2', type: 'text', code: 'Q3' },
  ],
} as never)

const scrollToEntity = jest.fn()
const moveQuestionDown = jest.fn()
const moveSection = jest.fn()

beforeEach(() => {
  jest.clearAllMocks()
  jest
    .spyOn(window, 'requestAnimationFrame')
    .mockImplementation((cb: FrameRequestCallback) => {
      cb(0)
      return 0
    })
  useSurveyEditorStore.setState({
    survey,
    defaults: new SettingSurvey({}),
    scrollToEntity,
    operations: { moveQuestionDown, moveSection } as never,
  })
})

describe('useElementPosition', () => {
  it('disables up on the first element and down on the last', () => {
    expect(
      renderHook(() => useElementPosition('question', 'Q1')).result.current,
    ).toEqual({ canMoveUp: false, canMoveDown: true })
    expect(
      renderHook(() => useElementPosition('question', 'Q3')).result.current,
    ).toEqual({ canMoveUp: true, canMoveDown: false })
  })

  it('reports nothing when not enabled', () => {
    expect(
      renderHook(() => useElementPosition('question', 'Q2', false)).result
        .current,
    ).toEqual({ canMoveUp: false, canMoveDown: false })
  })
})

describe('useElementMove', () => {
  it('moves a question, then scrolls it back into view and announces it', () => {
    moveQuestionDown.mockImplementation(() => {
      useSurveyEditorStore.setState({
        survey: new Survey({
          ...survey,
          elementIds: ['Q1', 'Q3', 'Q2'],
        } as never),
      })
    })
    const { result } = renderHook(() => useElementMove('question', 'Q2'))

    act(() => result.current.moveDown())

    expect(moveQuestionDown).toHaveBeenCalledWith('Q2')
    expect(scrollToEntity).toHaveBeenCalledWith(
      'element',
      'Q2',
      expect.anything(),
      expect.anything(),
    )
    expect(result.current.announcement).toMatch(/^Moved to position \d of 3$/)
  })

  it('moves a group to the neighbouring index', () => {
    const { result } = renderHook(() => useElementMove('group', 'S2'))

    act(() => result.current.moveUp())

    expect(moveSection).toHaveBeenCalledWith('S2', 0)
  })
})

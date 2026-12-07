import { fireEvent, render, screen } from '@testing-library/react'

import { StructureRowMoveNav } from './StructureRowMoveNav'

const moveUp = jest.fn()
const moveDown = jest.fn()
let position = { canMoveUp: true, canMoveDown: true }

jest.mock('appAdmin/component/SurveyEditor', () => ({
  useElementPosition: () => position,
  useElementMove: () => ({
    moveUp,
    moveDown,
    announcement: '',
    dialogState: { open: false, message: '', onConfirm: jest.fn() },
    closeDialog: jest.fn(),
  }),
}))

describe('StructureRowMoveNav', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    position = { canMoveUp: true, canMoveDown: true }
  })

  it('runs the same move operations as the canvas, without selecting the row', () => {
    const onRowClick = jest.fn()
    render(
      <div onClick={onRowClick}>
        <StructureRowMoveNav kind="question" id="Q1" />
      </div>,
    )

    fireEvent.click(screen.getByLabelText('Move question up'))
    fireEvent.click(screen.getByLabelText('Move question down'))

    expect(moveUp).toHaveBeenCalledTimes(1)
    expect(moveDown).toHaveBeenCalledTimes(1)
    expect(onRowClick).not.toHaveBeenCalled()
  })

  it('disables a direction at the ends of the survey', () => {
    position = { canMoveUp: false, canMoveDown: true }
    render(<StructureRowMoveNav kind="group" id="S1" />)

    expect(screen.getByLabelText('Cannot move group up')).toBeDisabled()
    expect(screen.getByLabelText('Move group down')).toBeEnabled()
  })
})

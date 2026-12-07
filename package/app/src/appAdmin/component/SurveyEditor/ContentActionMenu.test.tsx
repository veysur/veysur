import { fireEvent, render, screen } from '@testing-library/react'

import { ContentActionMenu } from './ContentActionMenu'

describe('ContentActionMenu', () => {
  it('deletes only after the confirm dialog', () => {
    const onDelete = jest.fn()
    render(<ContentActionMenu onDelete={onDelete} contentLabel="Intro" />)

    fireEvent.keyDown(screen.getByRole('button'), { key: 'Enter' })
    fireEvent.click(screen.getByRole('menuitem', { name: /Delete/ }))
    expect(onDelete).not.toHaveBeenCalled()

    fireEvent.click(screen.getByTestId('confirm-dialog-confirm'))
    expect(onDelete).toHaveBeenCalledTimes(1)
  })
})

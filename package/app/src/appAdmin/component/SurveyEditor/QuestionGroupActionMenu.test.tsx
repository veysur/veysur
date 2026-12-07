import { fireEvent, render, screen } from '@testing-library/react'
import { SurveySection } from 'veysur-common'

import { QuestionGroupActionMenu } from './QuestionGroupActionMenu'

const group = new SurveySection({ _id: 'S1', name: { en: 'Group' } })

describe('QuestionGroupActionMenu delete', () => {
  it('always offers Delete Group behind the confirm dialog', () => {
    const onDelete = jest.fn()
    render(
      <QuestionGroupActionMenu
        group={group}
        onDelete={onDelete}
        groupLabel="Group"
      />,
    )

    fireEvent.keyDown(screen.getByRole('button'), { key: 'Enter' })
    fireEvent.click(screen.getByRole('menuitem', { name: /Delete Group/ }))
    expect(onDelete).not.toHaveBeenCalled()

    fireEvent.click(screen.getByTestId('confirm-dialog-confirm'))
    expect(onDelete).toHaveBeenCalledTimes(1)
  })
})

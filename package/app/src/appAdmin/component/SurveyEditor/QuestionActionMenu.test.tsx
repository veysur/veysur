import { fireEvent, render, screen } from '@testing-library/react'
import { SurveyQuestion } from 'veysur-common'

import { QuestionActionMenu } from './QuestionActionMenu'

const question = new SurveyQuestion({ _id: 'Q001', type: 'text' })

const getTrigger = () => screen.getByRole('button')

describe('QuestionActionMenu visibility', () => {
  it('is hidden until hover or focus on an unfocused question', () => {
    render(<QuestionActionMenu question={question} onDuplicate={jest.fn()} />)

    const trigger = getTrigger()
    expect(trigger).toHaveClass('opacity-0')
    expect(trigger).toHaveClass('group-hover:opacity-100')
    expect(trigger).toHaveClass('group-focus-within:opacity-100')
    expect(trigger).toHaveClass('focus-visible:opacity-100')
  })

  it('is always visible on touch devices', () => {
    render(<QuestionActionMenu question={question} onDuplicate={jest.fn()} />)

    expect(getTrigger()).toHaveClass('[@media(hover:none)]:opacity-100')
  })

  it('is fully visible when the question is focused', () => {
    render(
      <QuestionActionMenu
        question={question}
        alwaysVisible
        onDuplicate={jest.fn()}
      />,
    )

    expect(getTrigger()).toHaveClass('opacity-100')
    expect(getTrigger()).not.toHaveClass('opacity-0')
  })
})

describe('QuestionActionMenu delete', () => {
  const open = () => fireEvent.keyDown(getTrigger(), { key: 'Enter' })

  it('offers Delete Question, guarded by the confirm dialog', () => {
    const onDelete = jest.fn()
    render(
      <QuestionActionMenu
        question={question}
        onDelete={onDelete}
        questionLabel="My question"
      />,
    )
    open()

    fireEvent.click(screen.getByRole('menuitem', { name: /Delete Question/ }))
    expect(onDelete).not.toHaveBeenCalled()
    expect(screen.getByTestId('confirm-dialog')).toHaveTextContent(
      'delete "My question"',
    )

    fireEvent.click(screen.getByTestId('confirm-dialog-confirm'))
    expect(onDelete).toHaveBeenCalledTimes(1)
  })

  it('offers Delete Details only when the question has details', () => {
    const withDetail = new SurveyQuestion({
      _id: 'Q002',
      type: 'text',
      detail: { en: 'More' },
    })
    render(
      <QuestionActionMenu
        question={withDetail}
        onDelete={jest.fn()}
        onDeleteDetail={jest.fn()}
      />,
    )
    open()

    expect(
      screen.getByRole('menuitem', { name: /Delete Details/ }),
    ).toBeInTheDocument()
  })

  it('omits Delete Details when there are none', () => {
    render(
      <QuestionActionMenu
        question={question}
        onDelete={jest.fn()}
        onDeleteDetail={jest.fn()}
      />,
    )
    open()

    expect(
      screen.queryByRole('menuitem', { name: /Delete Details/ }),
    ).toBeNull()
  })
})

import { render, screen } from '@testing-library/react'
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

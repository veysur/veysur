import { useState } from 'react'
import { render, screen, fireEvent } from '@testing-library/react'
import { SurveyEntity } from 'veysur-common'

import { QuestionTypeModal } from './QuestionTypeModal'

// Mirrors the real callers (AddElementPanel, QuestionTypeSelect): the parent
// must remount this component via a key derived from `open` for its
// selection state to reset between opens.
const Harness = () => {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button onClick={() => setOpen(true)}>open</button>
      <QuestionTypeModal
        key={open ? 'open' : 'closed'}
        open={open}
        onOpenChange={setOpen}
        onConfirm={() => setOpen(false)}
      />
    </>
  )
}

describe('QuestionTypeModal remount-on-reopen', () => {
  it('resets category/type selection on a close/reopen cycle', () => {
    render(<Harness />)

    fireEvent.click(screen.getByText('open'))
    fireEvent.click(screen.getByText('Choice'))
    fireEvent.click(screen.getByText('Yes/No'))

    // Selection collapses into a summary row once chosen
    expect(screen.getByRole('button', { name: 'Add Question' })).toBeEnabled()

    // Close via Cancel, then reopen
    fireEvent.click(screen.getByText('Cancel'))
    fireEvent.click(screen.getByText('open'))

    // Fresh instance: no type selected yet, so confirm stays disabled and
    // the category list is shown again
    expect(screen.getByRole('button', { name: 'Add Question' })).toBeDisabled()
    expect(screen.getByText('Select Category')).toBeInTheDocument()
  })

  it('pre-populates from initialType without leaking into a fresh add', () => {
    const Harness2 = () => {
      const [open, setOpen] = useState(false)
      const [editing, setEditing] = useState(false)
      return (
        <>
          <button onClick={() => setOpen(true)}>open</button>
          <QuestionTypeModal
            key={open ? 'open' : 'closed'}
            open={open}
            onOpenChange={setOpen}
            initialType={editing ? 'yesNo' : undefined}
            onConfirm={() => setOpen(false)}
          />
          <button onClick={() => setEditing(true)}>enableEditing</button>
        </>
      )
    }

    render(<Harness2 />)

    fireEvent.click(screen.getByText('enableEditing'))
    fireEvent.click(screen.getByText('open'))

    expect(screen.getByText('Change Type')).toBeEnabled()
  })
})

describe('QuestionTypeModal drill-down', () => {
  const renderModal = (initialType?: string, entity?: SurveyEntity) => {
    const onConfirm = jest.fn()
    render(
      <QuestionTypeModal
        open
        onOpenChange={jest.fn()}
        onConfirm={onConfirm}
        initialType={initialType}
        entity={entity}
      />,
    )
    return onConfirm
  }
  const button = (name: RegExp) => screen.getByRole('button', { name })

  it('replaces the category list with the types of the chosen category', () => {
    renderModal()

    fireEvent.click(button(/^Location/))

    expect(screen.queryByText('Select Category')).not.toBeInTheDocument()
    expect(button(/^Map$/)).toBeInTheDocument()
    expect(button(/All categories/)).toHaveFocus()
  })

  it('returns focus to the category that was left', () => {
    renderModal()

    fireEvent.click(button(/^Location/))
    fireEvent.click(button(/All categories/))

    expect(button(/^Location/)).toHaveFocus()
  })

  it('opens in the category of the current type and marks it', () => {
    renderModal('matrixText')

    expect(screen.queryByText('Select Category')).not.toBeInTheDocument()
    expect(button(/^Matrix Text Current$/)).toBeInTheDocument()
  })

  it('keeps the selection, and names it, while browsing other categories', () => {
    const onConfirm = renderModal('matrixText')

    fireEvent.click(button(/^Matrix Number$/))
    fireEvent.click(button(/All categories/))

    expect(screen.getByText('Selected: Matrix Number')).toBeInTheDocument()
    fireEvent.click(button(/^Location/))
    expect(screen.getByText('Selected: Matrix Number')).toBeInTheDocument()

    fireEvent.click(button(/^Change Type$/))
    expect(onConfirm).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'matrixNumber' }),
    )
  })
})

describe('QuestionTypeModal selection rules step', () => {
  const button = (name: RegExp) => screen.getByRole('button', { name })
  const renderModal = (initialType?: string, max?: number) => {
    const onConfirm = jest.fn()
    const entity =
      max === undefined
        ? undefined
        : ({
            attributes: { choiceMinMax: { min: 0, max } },
          } as unknown as SurveyEntity)
    render(
      <QuestionTypeModal
        open
        onOpenChange={jest.fn()}
        onConfirm={onConfirm}
        initialType={initialType}
        entity={entity}
      />,
    )
    return onConfirm
  }

  it('requires a choice before adding', () => {
    const onConfirm = renderModal()

    fireEvent.click(button(/^Choice/))
    fireEvent.click(button(/^Checkbox$/))

    expect(screen.getByText('How many can people select?')).toBeInTheDocument()
    expect(button(/^Add Question$/)).toBeDisabled()

    fireEvent.click(button(/^Select multiple$/))
    fireEvent.click(button(/^Add Question$/))

    expect(onConfirm).toHaveBeenCalledWith({
      type: 'checkbox',
      attributes: { choiceMinMax: { min: 0, max: 0 } },
    })
  })

  it('asks nothing for other settings', () => {
    const onConfirm = renderModal()

    fireEvent.click(button(/^Simple/))
    fireEvent.click(button(/^Text$/))
    fireEvent.click(button(/^Add Question$/))

    expect(onConfirm).toHaveBeenCalledWith({
      type: 'text',
      attributes: undefined,
    })
  })

  it('keeps an unchanged rule, including custom limits, when changing type', () => {
    const onConfirm = renderModal('checkbox', 3)

    fireEvent.click(button(/^Dropdown$/))
    expect(button(/^Select multiple$/)).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(button(/^Change Type$/))

    expect(onConfirm).toHaveBeenCalledWith({
      type: 'dropdown',
      attributes: undefined,
    })
  })

  it('sends the rule when it is changed', () => {
    const onConfirm = renderModal('checkbox', 1)

    fireEvent.click(button(/^Checkbox Current$/))
    fireEvent.click(button(/^Select multiple$/))
    fireEvent.click(button(/^Change Type$/))

    expect(onConfirm).toHaveBeenCalledWith({
      type: 'checkbox',
      attributes: { choiceMinMax: { min: 0, max: 0 } },
    })
  })
})

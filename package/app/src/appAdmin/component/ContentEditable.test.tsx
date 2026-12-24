import { fireEvent, render, screen } from '@testing-library/react'

import { ContentEditable } from './ContentEditable'

describe('ContentEditable', () => {
  test('shows markup in a value as text and creates no elements from it', () => {
    const value = '<img src=x onerror=alert(1)>'

    render(<ContentEditable testId="field" value={value} />)

    const field = screen.getByTestId('field')
    expect(field.querySelector('img')).toBeNull()
    expect(field.textContent).toBe(value)
  })

  test('reports edits as plain text', () => {
    const onChange = jest.fn()
    render(<ContentEditable testId="field" onChange={onChange} />)
    const field = screen.getByTestId('field')

    field.innerHTML = 'one <b>two</b>'
    fireEvent.input(field)

    expect(onChange).toHaveBeenCalledWith('one two')
  })
})

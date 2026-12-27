import { fireEvent, render, screen } from '@testing-library/react'

import { Calendar } from './calendar'

describe('Calendar', () => {
  it('reports the clicked day', () => {
    const onSelect = jest.fn()
    render(
      <Calendar
        mode="single"
        month={new Date(2026, 2, 1)}
        onSelect={onSelect}
      />,
    )

    fireEvent.click(screen.getByRole('button', { name: /March 17th, 2026/ }))

    expect(onSelect.mock.calls[0][0]).toEqual(new Date(2026, 2, 17))
  })

  it('offers month and year dropdowns showing the current month', () => {
    render(
      <Calendar
        mode="single"
        captionLayout="dropdown"
        month={new Date(2026, 2, 1)}
        startMonth={new Date(2020, 0)}
        endMonth={new Date(2030, 11)}
      />,
    )

    const [month, year] = screen.getAllByRole('combobox')
    expect(month).toHaveTextContent('Mar')
    expect(year).toHaveTextContent('2026')
  })

  it('changes month from the dropdown', () => {
    // jsdom lacks scrollIntoView, which the open select list calls
    Element.prototype.scrollIntoView = jest.fn()
    render(
      <Calendar
        mode="single"
        captionLayout="dropdown"
        defaultMonth={new Date(2026, 2, 1)}
        startMonth={new Date(2020, 0)}
        endMonth={new Date(2030, 11)}
      />,
    )

    fireEvent.keyDown(screen.getAllByRole('combobox')[0], { key: 'Enter' })
    fireEvent.keyDown(screen.getByRole('option', { name: 'May' }), {
      key: 'Enter',
    })

    expect(screen.getByRole('grid')).toHaveAccessibleName(/May 2026/)
  })
})

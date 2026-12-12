import { render, screen } from '@testing-library/react'

import { SelectionRules } from './SelectionRules'

describe('SelectionRules', () => {
  const element = (max: number) => (
    <SelectionRules
      config={{ name: 'choiceMinMax' } as never}
      isValid
      errors={{}}
      value={{ min: 0, max }}
      onChange={jest.fn()}
      entity={{ _id: 'Q1' } as never}
      hasDefaults={false}
      defaultValue={undefined}
    />
  )

  it('follows a rule changed elsewhere', () => {
    const { rerender } = render(element(1))
    const [single, multiple] = screen.getAllByRole('radio')
    expect(single).toBeChecked()

    rerender(element(0))

    expect(multiple).toBeChecked()
  })
})

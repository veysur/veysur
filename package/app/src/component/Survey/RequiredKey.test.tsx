import { render, screen } from '@testing-library/react'

import { BadgeRequired } from './BadgeRequired'
import { RequiredKey } from './RequiredKey'

describe('required marker', () => {
  it('is muted and hidden from assistive tech', () => {
    render(<BadgeRequired />)

    const marker = screen.getByTestId('required-marker')
    expect(marker).toHaveClass('text-muted-foreground')
    expect(marker).not.toHaveClass('text-destructive')
    expect(marker).toHaveAttribute('aria-hidden', 'true')
  })

  it('renders the key beside a muted marker', () => {
    render(<RequiredKey />)

    expect(screen.getByTestId('required-key')).toHaveTextContent('required')
    expect(screen.getByTestId('required-marker')).toBeInTheDocument()
  })
})

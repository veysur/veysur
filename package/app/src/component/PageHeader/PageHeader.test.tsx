import { FileText } from 'lucide-react'
import { render, screen } from '@testing-library/react'

import { PageHeader } from './PageHeader'

describe('PageHeader', () => {
  it('keeps the description with the title and spaces it below the heading', () => {
    render(
      <PageHeader
        icon={FileText}
        title="Surveys"
        description="Manage your surveys."
        showBack={false}
        inlineNav={<button type="button">New</button>}
      />,
    )

    const heading = screen.getByRole('heading', { level: 1, name: 'Surveys' })
    const description = screen.getByText('Manage your surveys.')
    const titleBlock = heading.parentElement?.parentElement

    expect(titleBlock).toContainElement(description)
    expect(description).toHaveClass('mt-1')
    expect(screen.getByRole('button', { name: 'New' })).toBeInTheDocument()
  })

  it('omits the description when none is provided', () => {
    const { container } = render(
      <PageHeader title="Surveys" showBack={false} />,
    )

    expect(container.querySelector('p')).toBeNull()
  })
})

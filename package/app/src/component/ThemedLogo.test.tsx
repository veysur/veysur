import { render, screen } from '@testing-library/react'

import { ThemedLogo } from './ThemedLogo'

describe('ThemedLogo', () => {
  it('shows the dark wordmark in light mode and the light one in dark mode', () => {
    render(<ThemedLogo className="h-12" />)
    const [forLightMode, forDarkMode] = screen.getAllByAltText('VeySur')

    expect(forLightMode).toHaveAttribute('src', '/image/veysur-logo-light.svg')
    expect(forLightMode).toHaveClass('dark:hidden', 'h-12')
    expect(forDarkMode).toHaveAttribute('src', '/image/veysur-logo-dark.svg')
    expect(forDarkMode).toHaveClass('hidden', 'dark:block', 'h-12')
  })
})

import React from 'react'

import { cn } from 'common/cn'

/** The VeySur wordmark in the variant that suits the current colour scheme. */
export const ThemedLogo: React.FC<{ className?: string }> = ({ className }) => (
  <>
    <img
      src="/image/veysur-logo-light.svg"
      alt="VeySur"
      className={cn('dark:hidden', className)}
    />
    <img
      src="/image/veysur-logo-dark.svg"
      alt="VeySur"
      className={cn('hidden dark:block', className)}
    />
  </>
)

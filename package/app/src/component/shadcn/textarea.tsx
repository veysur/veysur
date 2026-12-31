import * as React from 'react'

import { cn } from 'common/cn'

const Textarea = React.forwardRef<
  HTMLTextAreaElement,
  React.ComponentProps<'textarea'> & { variant?: 'default' | 'mono' }
>(({ className, variant = 'default', ...props }, ref) => {
  return (
    <textarea
      className={cn(
        'flex min-h-15 w-full min-w-24 rounded-md border border-input bg-input/15 dark:bg-input/23 px-3 py-2 text-base shadow-sm placeholder:text-muted-foreground outline-hidden disabled:cursor-not-allowed disabled:opacity-50 md:text-sm',
        'focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]',
        'aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 aria-invalid:border-destructive',
        variant === 'mono' && 'font-mono',
        className,
      )}
      ref={ref}
      {...props}
    />
  )
})
Textarea.displayName = 'Textarea'

export { Textarea }

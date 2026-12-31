import * as React from 'react'
import { Checkbox as CheckboxPrimitive } from 'radix-ui'
import { cn } from 'common/cn'
import { Check } from 'lucide-react'

const checkboxVariants = {
  default: '',
  answer:
    'transition-transform duration-150 hover:scale-110 active:scale-95 data-[state=unchecked]:hover:border-primary data-[state=unchecked]:hover:bg-muted',
  destructive:
    'border-destructive/60 data-[state=checked]:bg-destructive data-[state=checked]:border-destructive',
}

type CheckboxProps = React.ComponentPropsWithoutRef<
  typeof CheckboxPrimitive.Root
> & {
  variant?: keyof typeof checkboxVariants
}

const Checkbox = React.forwardRef<
  React.ElementRef<typeof CheckboxPrimitive.Root>,
  CheckboxProps
>(({ className, variant = 'default', ...props }, ref) => (
  <CheckboxPrimitive.Root
    ref={ref}
    className={cn(
      'peer h-5 w-5 shrink-0 flex items-center justify-center overflow-hidden rounded-sm border-2 border-muted-foreground/30 shadow focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-ring cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 data-[state=checked]:border-primary data-[state=checked]:bg-primary data-[state=checked]:text-primary-foreground',
      checkboxVariants[variant],
      className,
    )}
    {...props}
  >
    <CheckboxPrimitive.Indicator
      className={cn('flex items-center justify-center text-current')}
    >
      <Check className="h-3.5 w-3.5" strokeWidth={3} />
    </CheckboxPrimitive.Indicator>
  </CheckboxPrimitive.Root>
))
Checkbox.displayName = CheckboxPrimitive.Root.displayName

export { Checkbox }

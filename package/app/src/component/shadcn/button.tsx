import * as React from 'react'
import { Slot as SlotPrimitive } from 'radix-ui'
import { cva, type VariantProps } from 'class-variance-authority'

import { cn } from '@/common/cn'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/component/shadcn/tooltip'

const buttonVariants = cva(
  "inline-flex cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-md text-sm font-medium transition-all disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-4 shrink-0 [&_svg]:shrink-0 outline-hidden focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px] aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 aria-invalid:border-destructive",
  {
    variants: {
      variant: {
        default: 'bg-primary text-primary-foreground hover:bg-primary/90',
        destructive:
          'bg-destructive text-white hover:bg-destructive/90 focus-visible:ring-destructive/20 dark:focus-visible:ring-destructive/40 dark:bg-destructive/60',
        outline:
          'border bg-background shadow-xs hover:bg-accent hover:text-accent-foreground dark:bg-input/30 dark:border-input dark:hover:bg-input/50',
        secondary:
          'bg-secondary text-secondary-foreground hover:bg-secondary/80',
        'link-destructive': 'text-destructive hover:bg-destructive/8',
        ghost:
          'hover:bg-accent hover:text-accent-foreground dark:hover:bg-accent/50',
        link: 'text-primary underline-offset-4 hover:underline',
        header:
          'text-header-foreground/70 underline-offset-4 hover:bg-transparent hover:text-primary hover:underline',
        headerProject:
          'h-auto py-1 text-base font-medium text-header-foreground/80 hover:bg-accent hover:text-primary dark:hover:bg-accent/50',
        footerLink:
          'h-auto p-0 hover:bg-transparent hover:text-footer-foreground',
        'outline-destructive':
          'border border-destructive bg-background text-destructive shadow-xs hover:bg-destructive hover:text-destructive-foreground dark:bg-input/30 dark:border-destructive dark:hover:bg-destructive',
        'ghost-destructive':
          'text-muted-foreground hover:bg-destructive/10 hover:text-destructive',
        'destructive-ghost':
          'text-destructive hover:bg-destructive hover:text-destructive-foreground',
        overlay: 'text-white hover:bg-white/20 hover:text-white',
        'ghost-muted':
          'text-muted-foreground hover:bg-accent hover:text-foreground dark:hover:bg-accent/50',
        'ghost-warning':
          'text-warning hover:bg-accent hover:text-warning/80 dark:hover:bg-accent/50',
        'ghost-danger':
          'text-destructive hover:bg-destructive/10 hover:text-destructive',
        picker:
          'border border-input bg-background font-normal shadow-xs hover:bg-accent hover:text-accent-foreground dark:bg-input/30 dark:border-input dark:hover:bg-input/50',
        answer:
          'transition-transform duration-150 hover:scale-110 active:scale-95',
        answerSelected:
          'bg-primary text-primary-foreground shadow hover:bg-primary/90 transition-transform duration-150 hover:scale-110 active:scale-95 ring-primary',
        sectionHeader:
          'h-auto w-full justify-between rounded-none border-b border-border px-3 py-2 hover:bg-muted/50',
        sectionHeaderDestructive:
          'h-auto w-full justify-between rounded-none border-2 border-destructive/50 px-3 py-2 text-(--alert-error-fg) hover:bg-muted/40',
        listRow:
          'h-auto w-full justify-start px-3 py-3 text-left hover:bg-muted',
        listRowSelected:
          'h-auto w-full justify-start px-3 py-3 text-left bg-primary text-primary-foreground shadow hover:bg-primary/90',
      },
      size: {
        default: 'h-9 px-4 py-2 has-[>svg]:px-3',
        sm: 'h-8 rounded-md gap-1.5 px-3 has-[>svg]:px-2.5',
        xs: 'h-7 rounded-md gap-1 px-2 text-xs',
        lg: 'h-10 rounded-md px-6 has-[>svg]:px-4',
        auto: 'h-auto p-0',
        icon: 'size-9',
        'icon-sm': 'size-8',
        'icon-lg': 'size-10',
        'icon-xs': 'size-7',
        'icon-xxs': 'size-6',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
)

function Button({
  className,
  variant,
  size,
  asChild = false,
  tooltip,
  disabled,
  invalid,
  onClick,
  ...props
}: React.ComponentProps<'button'> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean
    tooltip?: string | React.ComponentProps<typeof TooltipContent>
    invalid?: boolean
  }) {
  const Comp = asChild ? SlotPrimitive.Slot : 'button'

  // A native `disabled` attribute suppresses pointer/hover events in most
  // browsers, which would stop this element - the Tooltip's asChild trigger -
  // from ever showing an explanatory tooltip. When a tooltip is present,
  // disable via aria-disabled and a blocked click handler instead, so hover
  // still reaches it.
  const disabledWithTooltip = Boolean(disabled) && Boolean(tooltip)

  const button = (
    <Comp
      data-slot="button"
      className={cn(
        buttonVariants({ variant, size }),
        disabledWithTooltip && 'opacity-50 cursor-not-allowed',
        invalid && 'border-destructive',
        className,
      )}
      disabled={disabledWithTooltip ? undefined : disabled}
      aria-disabled={disabledWithTooltip || undefined}
      onClick={disabledWithTooltip ? undefined : onClick}
      {...props}
    />
  )

  if (!tooltip) {
    return button
  }

  if (typeof tooltip === 'string') {
    tooltip = {
      children: tooltip,
    }
  }

  return (
    <Tooltip>
      <TooltipTrigger asChild>{button}</TooltipTrigger>
      <TooltipContent {...tooltip} />
    </Tooltip>
  )
}

export { Button, buttonVariants }

import { cn } from 'common/cn'

/**
 * Shared look of a Structure panel row. The focused row gets the same tint as
 * the focused card on the canvas, plus the left bar, so the two read as one.
 */
export function structureRowClass(
  { focused }: { focused: boolean },
  ...extra: Parameters<typeof cn>
): string {
  return cn(
    'cursor-pointer border-0 border-l-4 transition-colors',
    focused
      ? 'border-primary bg-editor-focus font-medium'
      : 'border-transparent',
    ...extra,
  )
}

/** `aria-current` for a row, so assistive tech announces the focused one. */
export function structureRowAria(focused: boolean): {
  'aria-current': 'true' | undefined
} {
  return { 'aria-current': focused ? 'true' : undefined }
}

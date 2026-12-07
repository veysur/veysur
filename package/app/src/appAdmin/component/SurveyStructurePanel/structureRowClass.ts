import { cn } from 'common/cn'

/**
 * Visual rank of a row: bookends (title, welcome, thank you) are the quietest,
 * groups are semibold, questions are regular and indented under their group.
 */
export type StructureRowTone = 'bookend' | 'group' | 'question'

const TONE_CLASS: Record<StructureRowTone, (focused: boolean) => string> = {
  bookend: (focused) =>
    focused ? 'text-xs text-foreground' : 'text-xs text-muted-foreground',
  group: () => 'text-xs font-semibold',
  question: () => 'pl-6',
}

/**
 * Shared look of a Structure panel row. The focused row gets the same tint as
 * the focused card on the canvas, plus the left bar, so the two read as one.
 */
export function structureRowClass(
  { focused, tone }: { focused: boolean; tone: StructureRowTone },
  ...extra: Parameters<typeof cn>
): string {
  return cn(
    'cursor-pointer border-0 border-l-4 transition-colors',
    focused
      ? 'border-primary bg-editor-focus font-medium'
      : 'border-transparent',
    TONE_CLASS[tone](focused),
    ...extra,
  )
}

/** `aria-current` for a row, so assistive tech announces the focused one. */
export function structureRowAria(focused: boolean): {
  'aria-current': 'true' | undefined
} {
  return { 'aria-current': focused ? 'true' : undefined }
}

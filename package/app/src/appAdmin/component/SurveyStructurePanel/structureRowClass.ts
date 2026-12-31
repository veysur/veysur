/**
 * shared aria attributes for structure panel rows.
 */
export function structureRowAria(focused: boolean): {
  'aria-current': 'true' | undefined
} {
  return { 'aria-current': focused ? 'true' : undefined }
}

/**
 * What a link field accepts while it is being edited and saved: empty, or
 * anything starting http:// or https://. Deliberately lenient, so autosave
 * never rejects a half-typed address. Check with `isHttpUrl` before navigating.
 */
export const HTTP_PREFIX_OR_EMPTY = /^(https?:\/\/[\s\S]*)?$/i

export const HTTP_PREFIX_MESSAGE = 'URL must start with http:// or https://'

export function hasHttpPrefixOrEmpty(value: string): boolean {
  return HTTP_PREFIX_OR_EMPTY.test(value)
}

/** A complete http or https URL: the only kind a browser may be sent to. */
export function isHttpUrl(value: string): boolean {
  if (!/^https?:\/\/\S+$/i.test(value)) return false
  try {
    new URL(value)
    return true
  } catch {
    return false
  }
}

/**
 * Where to send the player after sign-in: a path on this site, or the profile
 * page if `value` is anything else.
 * Blocks open redirects such as "//evil.example" or "https://evil.example".
 */
export function safeReturnTo(value: string | null | undefined): string {
  if (!value || !value.startsWith('/') || value.startsWith('//') || value.startsWith('/\\')) {
    return '/account'
  }
  return value
}

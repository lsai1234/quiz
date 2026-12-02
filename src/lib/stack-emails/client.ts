/**
 * The email test's browser-safe half: checking an address, and remembering on
 * this device that one was given, so the gate asks once.
 */

/** An address, made safe: lowercased, or null if it isn't one. Loose on purpose: a stricter pattern only turns real people away. */
export function cleanEmail(input: unknown): string | null {
  if (typeof input !== 'string') return null
  const email = input.trim().toLowerCase()
  if (email.length > 254) return null
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) ? email : null
}

const GIVEN_KEY = 'chrgd-stack-email'

/** Whether an email was given on this device: the gate asks once. */
export function emailGiven(): boolean {
  try {
    return Boolean(window.localStorage.getItem(GIVEN_KEY))
  } catch {
    return false
  }
}

export function rememberEmailGiven(): void {
  try {
    window.localStorage.setItem(GIVEN_KEY, new Date().toISOString())
  } catch {
    // Private mode: they'll be asked again next time, which is all.
  }
}

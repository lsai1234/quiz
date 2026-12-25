/** Longest name of an exercise, activity, session or habit of theirs. */
export const NAME_MAX = 40

/** Something they typed, made safe to keep and show: one short line, no markup. */
export function ownName(raw: unknown, max = NAME_MAX): string | null {
  if (typeof raw !== 'string') return null
  const name = raw
    .replace(/[\p{C}<>]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max)
    .trim()
  return /[\p{L}\p{N}]/u.test(name) ? name : null
}

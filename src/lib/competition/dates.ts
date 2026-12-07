/**
 * The Christmas giveaway ends with 2026 (midnight UK time, which is UTC in
 * winter): from 1 January the results page shows "Save your stack" in the
 * giveaway's place and the email step never blocks, whatever the campaign's
 * own closing date says. The terms page stays live. Move this for a future
 * giveaway.
 */
export const GIVEAWAY_ENDS_AT = Date.parse('2027-01-01T00:00:00Z')

export function giveawayOver(now: number = Date.now()): boolean {
  return now >= GIVEAWAY_ENDS_AT
}

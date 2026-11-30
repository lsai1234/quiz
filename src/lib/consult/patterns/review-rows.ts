/**
 * The pattern-led consult's wording, for the review pack (phase 4): every
 * pattern's name, line, stack reason and keep-out reason; every clue as it's
 * shown under "Because"; the habits and the signposts; and the round's own
 * lines. Read from the library and `ROUND_COPY`, so the sheet is what's on
 * screen.
 *
 * Only shown when the hub's consult version is "Pattern-led".
 */

import type { ReviewRow } from '../review-pack'
import { HABITS, SIGNPOSTS } from './sources'
import { TRAITS } from './traits'
import { PATTERNS } from './patterns'
import { FINDING_WEIGHT } from './effects'
import { ROUND_COPY } from './round'
import type { PatternDef } from './types'

const WHERE = 'Pattern-led consult (hub: Consult version)'

const needs = (p: PatternDef) =>
  Object.entries(p.needs)
    .map(([need, w]) => `${need} ${w}`)
    .join(', ')

export function patternRoundRows(): ReviewRow[] {
  const rows: ReviewRow[] = []
  for (const p of PATTERNS as PatternDef[]) {
    const where = `${WHERE}, pattern “${p.id}” (patterns/patterns.ts)`
    rows.push(['Pattern round: patterns', `${where}: name`, p.name, `Kind: ${p.kind}`])
    rows.push(['Pattern round: patterns', `${where}: line`, p.line])
    if (p.because) {
      rows.push([
        'Pattern round: patterns',
        `${where}: stack reason`,
        p.because,
        `Product reason for: ${needs(p)}. Counts ×${FINDING_WEIGHT.found} when found, ×${FINDING_WEIGHT.possible} when worth a closer look; not at all after “Not quite”`,
      ])
    }
    if (p.keepOut?.length && p.keepOutWhy) {
      rows.push(['Pattern round: patterns', `${where}: keep-out`, p.keepOutWhy, `Keeps out: ${p.keepOut.join(', ')}, when found. Shown as “Kept out: …, because …”`])
    }
  }
  for (const t of TRAITS) {
    const where = `${WHERE}, clue “${t.id}” (patterns/traits.ts)`
    rows.push(['Pattern round: clues', `${where}: when it’s there`, t.label, 'Shown under “Because” or “Not …, because”'])
    rows.push(['Pattern round: clues', `${where}: when it isn’t`, t.no, 'Shown under “Not …, because”'])
  }
  for (const h of HABITS.filter((x) => x.status === 'live')) {
    rows.push(['Pattern round: habits', `${WHERE}, “What helps”: habit “${h.id}” (patterns/sources.ts)`, h.text, `Source: ${h.source}`])
  }
  for (const s of SIGNPOSTS) {
    rows.push(['Pattern round: signposts', `${WHERE}, reveal and “What helps”: signpost “${s.id}” (patterns/sources.ts)`, s.text, `Shown first, when: ${s.when}. Source: ${s.source}`])
  }
  for (const [screen, lines] of Object.entries(ROUND_COPY)) {
    for (const [key, line] of Object.entries(lines)) {
      rows.push(['Pattern round: screens', `${WHERE}, ${screen}: ${key} (patterns/round.ts ROUND_COPY)`, line])
    }
  }
  return rows
}

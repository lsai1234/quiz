/**
 * @jest-environment node
 */
/**
 * The review pack is the code's own wording, so it has to stay in step with
 * it: change a reason, a pattern line or a claim and the committed sheet is
 * stale until `npm run review-pack:consult` is run and the change reviewed.
 */
import { readFileSync } from 'fs'
import { join } from 'path'
import { buildReviewPack, reviewPackRows } from '../review-pack'
import { PATTERNS } from '../pinpoint/library'
import { CLAIMS_BY_KIND } from '../claims'
import { STOP_COPY } from '../circuit'
import { PHARMACIST_NOTE } from '../pharmacist-note'
import { DRAWN_ITEMS } from '../pinpoint/drawn'
import { STORY_COPY } from '../story-copy'

const ROOT = process.cwd()
const input = {
  engineSource: readFileSync(join(ROOT, 'src/lib/consult/engine.ts'), 'utf8'),
  rosterCsv: readFileSync(join(ROOT, 'docs/rosters/chrgd-roster.csv'), 'utf8'),
}

it('matches the committed docs/consult-review-pack.csv', () => {
  expect(readFileSync(join(ROOT, 'docs/consult-review-pack.csv'), 'utf8')).toBe(buildReviewPack(input))
})

it('lists everything the plan names', () => {
  const rows = reviewPackRows(input)
  const wording = new Set(rows.map((r) => r[2]))
  for (const p of PATTERNS) for (const w of [p.name, p.line, p.because]) expect(wording).toContain(w)
  for (const s of Object.values(STOP_COPY)) for (const w of [s.title, s.body, s.who]) expect(wording).toContain(w)
  for (const w of Object.values(PHARMACIST_NOTE)) expect(wording).toContain(w)
  const claimRows = rows.filter((r) => r[0] === 'Claims')
  expect(claimRows).toHaveLength(Object.values(CLAIMS_BY_KIND).flat().length)
  for (const section of ['Circuit check: items', 'Circuit check: outcomes', 'Circuit check: keep-out reasons', 'Weight loss: rules', 'Creatine for older adults', 'Engine reasons', 'Glossary']) {
    expect(rows.some((r) => r[0] === section)).toBe(true)
  }
  // The engine's inline reasons are read from its source, not copied.
  // Shape your day's reasons (plan Phase 7.4): every line the drawn day can add.
  for (const item of DRAWN_ITEMS) for (const line of Object.values(item.said)) expect(wording).toContain(line!.replace('{dip}', '4pm'))
  // The read's story (plan Phase 8): every line of its own.
  for (const line of Object.values(STORY_COPY)) expect(wording).toContain(line)
  expect(wording).toContain('Vitamin D needs rise with age')
  expect(wording).toContain('To keep your fluids and salts up when you feel queasy')
})

it('lists the pattern-led consult’s wording (pattern engine phase 4)', async () => {
  const { PATTERNS: ROUND_PATTERNS } = await import('../patterns/patterns')
  const { TRAITS } = await import('../patterns/traits')
  const { HABITS, SIGNPOSTS } = await import('../patterns/sources')
  const { ROUND_COPY } = await import('../patterns/round')
  const wording = new Set(reviewPackRows(input).map((r) => r[2]))
  for (const p of ROUND_PATTERNS) for (const w of [p.name, p.line, p.because, p.keepOutWhy]) if (w) expect(wording).toContain(w)
  for (const t of TRAITS) for (const w of [t.label, t.no]) expect(wording).toContain(w)
  for (const h of HABITS) if (h.status === 'live') expect(wording).toContain(h.text)
  for (const s of SIGNPOSTS) expect(wording).toContain(s.text)
  for (const lines of Object.values(ROUND_COPY)) for (const w of Object.values(lines)) expect(wording).toContain(w)
})

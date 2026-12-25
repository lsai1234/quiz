/**
 * What the pattern-led consult's round changes in the stack (phase 4).
 *
 * Only in the pattern-led consult, and only from the leads the reveal showed
 * (`matchedReadings`), so the box follows what the person was just told. The
 * closest match, and any Amp is sure of, add their needs in full, with the
 * reason line ("For your short nights"); the others add half. Keep-outs follow
 * the closest match and anything sure.
 *
 * The weights go into the same need scoring as everything else. Pure.
 */

import type { ConsultAnswers } from '../types'
import { readPatterns, readTraits } from './engine'
import { PATTERN_BY_ID } from './patterns'
import { engineInput, matchedReadings } from './round'
import type { PatternDef } from './types'

/**
 * How much a pattern's needs count. Its needs run 1 to 4; a top goal adds up
 * to 6 and a confirmed Pinpoint pattern 3 to 5, so a finding counts half as
 * much again to sit beside them.
 */
export const FINDING_WEIGHT = { found: 1.5, possible: 0.75 } as const

export interface PatternEffect {
  pattern: PatternDef
  factor: number
  /** The closest match, or one Amp is sure of: only these keep things out. */
  found: boolean
}

const cache = new WeakMap<ConsultAnswers, PatternEffect[]>()

export function patternEffects(a: ConsultAnswers): PatternEffect[] {
  if (a.engine !== 'patterns' || !a.patterns) return []
  const hit = cache.get(a)
  if (hit) return hit
  const out = matchedReadings(a, readPatterns(readTraits(engineInput(a))))
    .map((r, i) => ({ pattern: PATTERN_BY_ID[r.id] as PatternDef, found: r.state === 'likely' || (i === 0 && r.state === 'possible') }))
    .filter((e) => e.pattern.kind === 'cause')
    .map((e) => ({ ...e, factor: e.found ? FINDING_WEIGHT.found : FINDING_WEIGHT.possible }))
  cache.set(a, out)
  return out
}

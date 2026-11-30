/**
 * What the pattern-led consult's round changes in the stack (phase 4).
 *
 * Only in the pattern-led consult. Each finding the person didn't say "Not
 * quite" to adds its needs, with its reason line ("For your short nights");
 * a lead still worth a closer look adds them at half that, as an unchecked
 * hunch does in Pinpoint. Keep-outs follow findings only.
 *
 * The weights go into the same need scoring as everything else. Pure.
 */

import type { ConsultAnswers } from '../types'
import { readPatterns, readTraits } from './engine'
import { PATTERN_BY_ID, type PatternId } from './patterns'
import { engineInput } from './round'
import type { PatternDef } from './types'

/**
 * How much a pattern's needs count. Its needs run 1 to 4; a top goal adds up
 * to 6 and a confirmed Pinpoint pattern 3 to 5, so a finding counts half as
 * much again to sit beside them.
 */
export const FINDING_WEIGHT = { found: 1.5, possible: 0.75 } as const

/** The leads worth a closer look that count: as many as the reveal shows. */
const POSSIBLE_SHOWN = 4

export interface PatternEffect {
  pattern: PatternDef
  factor: number
  /** A finding (not just a lead): only these keep things out. */
  found: boolean
}

const cache = new WeakMap<ConsultAnswers, PatternEffect[]>()

export function patternEffects(a: ConsultAnswers): PatternEffect[] {
  if (a.engine !== 'patterns' || !a.patterns) return []
  const hit = cache.get(a)
  if (hit) return hit
  const said = a.patterns.feedback
  const readings = readPatterns(readTraits(engineInput(a)))
  const def = (id: PatternId) => PATTERN_BY_ID[id] as PatternDef
  const counts = (id: PatternId) => def(id).kind === 'cause' && said[id] !== 'not-quite'
  const found = readings.filter((r) => r.state === 'likely' && counts(r.id))
  const possible = readings
    .filter((r) => r.state === 'possible' && counts(r.id))
    .sort((x, y) => y.score - x.score)
    .slice(0, POSSIBLE_SHOWN)
  const out = [
    ...found.map((r) => ({ pattern: def(r.id), factor: FINDING_WEIGHT.found, found: true })),
    ...possible.map((r) => ({ pattern: def(r.id), factor: FINDING_WEIGHT.possible, found: false })),
  ]
  cache.set(a, out)
  return out
}

/**
 * Amp's pattern engine: the library (phase 1). See `types.ts` for how the
 * layers fit together, and `check.ts` for the rules the library keeps.
 */

export * from './types'
export { AREAS, HABITS, SIGNPOSTS, SOURCES } from './sources'
export { TRAITS, TRAIT_BY_ID, type TraitId } from './traits'
export { PATTERNS, PATTERN_BY_ID, PATTERN_IDS, type PatternId } from './patterns'
export { COMPLAINTS } from './complaints'
export { checkLibrary, checkQuestions, reach, signature } from './check'
export * from './engine'
export * from './verdict'
export { measure, whoFrom } from './measure'
export { QUESTIONS, QUESTION_BY_ID, TRAINS_GATE, type QuestionDef, type OptionDef, type Evidence, type QuestionKind, type AskIf } from './questions'

import { PATTERNS, type PatternId } from './patterns'
import type { ComplaintId } from './types'

/** The patterns that could be behind a complaint: its lookalike group. */
export function lookalikesFor(complaint: ComplaintId): PatternId[] {
  return PATTERNS.filter((p) => p.complaints.includes(complaint)).map((p) => p.id)
}

/**
 * The words around "Your read" (plan Phase 5), on Fully charged and on the
 * results page. Scripted, in the review pack. Labels only: nothing here says
 * what a product does or what anything will do for someone. The pattern
 * names and lines are the Pinpoint library's; the evidence is their own
 * answers.
 */
import { GOAL_LABEL } from './summary'
import type { ConsultGoal } from './types'

export const READ_COPY = {
  heading: 'Your read',
  pinpointed: 'Pinpointed',
  partly: 'Partly',
  youSaid: 'You said',
  seeMyStack: 'See my stack',
  tryThisWeek: 'Try this week',
  tryThisWeekNote: 'Free, and worked out from your answers.',
  gpCheck: 'Worth a GP check',
  whatWeChecked: 'What we checked',
  source: 'Source',
  /** An unmet goal, with a fix to try instead. */
  unmetWithFix: (goal: ConsultGoal) => `Nothing we stock is right for ${GOAL_LABEL[goal].toLowerCase()}, so here’s what to try instead.`,
  /** An unmet goal with no approved fix yet: said honestly, with no promise of one. */
  unmet: (goal: ConsultGoal) => `Nothing we stock is right for ${GOAL_LABEL[goal].toLowerCase()}.`,
  /** The pattern-led consult: what Amp's questions found, by name (pattern engine phase 4). */
  roundFound: (names: string[]) => {
    // Mid-sentence, so the names drop their capital.
    const n = names.map((x) => (x ? x[0].toLowerCase() + x.slice(1) : x))
    return `From Amp’s questions: ${n.length > 1 ? `${n.slice(0, -1).join(', ')} and ${n[n.length - 1]}` : n[0] ?? ''}.`
  },
  /** The pattern-led consult, when the round found nothing to act on. */
  roundNothing: 'Amp’s questions didn’t turn up anything that needs fixing.',
} as const

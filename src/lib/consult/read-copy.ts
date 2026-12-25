/**
 * The words around "Your read" (plan Phase 5), on Fully charged and on the
 * results page. Scripted, in the review pack. Labels only: nothing here says
 * what a product does or what anything will do for someone. The pattern
 * names and lines are the Pinpoint library's; the evidence is their own
 * answers.
 */
import { GOAL_LABEL } from './summary'
import type { ConsultGoal } from './types'

/** Mid-sentence, a name drops its capital. */
const lower = (x: string) => (x ? x[0].toLowerCase() + x.slice(1) : x)

export const READ_COPY = {
  heading: 'Your read',
  pinpointed: 'Pinpointed',
  partly: 'Partly',
  youSaid: 'You said',
  seeMyStack: 'See my stack',
  /** At the top of the results, in place of their goals: the closest pattern. */
  mostLikeYou: (name: string) => `Most like you: ${name}.`,
  tryThisWeek: 'Try this week',
  tryThisWeekNote: 'Free, and worked out from your answers.',
  gpCheck: 'Worth a GP check',
  whatWeChecked: 'What we checked',
  source: 'Source',
  /** An unmet goal, with a fix to try instead. */
  unmetWithFix: (goal: ConsultGoal) => `Nothing we stock is right for ${GOAL_LABEL[goal].toLowerCase()}, so here’s what to try instead.`,
  /** An unmet goal with no approved fix yet: said honestly, with no promise of one. */
  unmet: (goal: ConsultGoal) => `Nothing we stock is right for ${GOAL_LABEL[goal].toLowerCase()}.`,
  /** The pattern-led consult: what Amp's questions pointed to, by name, closest first. */
  roundFound: ([top, ...rest]: string[]) => `From Amp’s questions: ${lower(top)} is the closest match.${rest.length ? ` Also possible: ${rest.map(lower).join(' and ')}.` : ''}`,
} as const

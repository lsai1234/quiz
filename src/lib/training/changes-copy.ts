/**
 * "What's changed" and the confirm before a big change: the words. One place,
 * so the screens and the log say the same thing.
 */

import { exerciseById } from './library'
import { WEEKDAY_LONG } from './copy'
import type { Weekday } from './types'

const name = (id: string) => exerciseById(id)?.name ?? id

export const CHANGES_COPY = {
  title: 'What’s changed',
  empty: 'Nothing yet. Changes to your plan show here, with who made them.',
  byYou: 'You',
  byProgramme: 'Your programme',
  // The confirm.
  newWeekTitle: 'This builds you a new week',
  newWeekBody: 'Your sessions get new exercises, built from your setup. Your logged weights stay.',
  someTitle: 'Some exercises change',
  allStay: 'Your exercises stay; only what you changed moves.',
  someBody: (kept: number, total: number) => `${kept} of your ${total} exercises stay; the rest change to suit the new setup.`,
  goes: 'These go:',
  lostTrainer: (exercise: string, trainer: string) => `${exercise}, which ${trainer} chose for you`,
  lostYou: (exercise: string) => `${exercise}, your own swap`,
  confirmNew: 'Build my new week',
  confirmChange: 'Make the change',
  keep: 'Keep my week as it is',
  startAgainTitle: 'Start again from scratch?',
  startAgainBody: 'Your plan goes, and you set it up again. Your logged weights and runs stay.',
  startAgainConfirm: 'Start again',
  // The log.
  setup: (what: string) => `Changed your setup: ${what}`,
  swap: (from: string, to: string) => `Swapped ${name(from)} for ${name(to)}`,
  addActivity: (what: string, day: Weekday) => `Added ${what} on ${WEEKDAY_LONG[day]}`,
  removed: (what: string) => `Took out ${what}`,
  moved: (what: string, day: Weekday) => `Moved ${what} to ${WEEKDAY_LONG[day]}`,
  newDay: (what: string) => `New exercises for ${what}`,
  newWeek: 'Built a new week from your setup',
  programme: (weeks: number) => `Started a ${weeks}-week programme`,
  programmeStop: 'Stopped the programme',
  built: 'Built your plan',
} as const

/** The setup's fields, in words, for "Changed your setup: days, focus". */
export const SETUP_FIELD: Record<string, string> = {
  days: 'training days',
  minutes: 'session length',
  focus: 'focus',
  goals: 'what you’re after',
  goalNote: 'something else',
  split: 'split',
  equipment: 'kit',
  experience: 'experience',
  avoid: 'areas to work around',
  trainAt: 'where you train',
}

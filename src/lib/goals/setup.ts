import type { Goal } from '@/lib/types'
import type { ConsultGoal } from '@/lib/consult/types'
import { GOALS_DATA, WELLBEING_DATA } from '@/lib/quiz-goals'

/**
 * Every goal's landing setup, in one place.
 *
 * An ad for a goal links to `/quiz?goal={slug}`, and the screen it opens, the
 * track the quiz starts on, the Session Stack it suggests and the shop filter
 * behind "Just browse" all come from the row here. The words on the screen come
 * from the templates in `landing-copy.ts`; nothing about a goal is written into
 * a component.
 *
 * ── Slugs ───────────────────────────────────────────────────────────────────
 * `slug` is the public one, printed on ads and on the link sheet. `goal` is the
 * quiz's own id for the same goal, which the store, the engine and the shop's
 * product tags all use. They differ for five goals (`lean` is the quiz's
 * `cutting`, and so on). A link may use either, so a link made before the
 * public slugs existed still opens the right screen.
 *
 * `name` is how the goal reads inside a sentence ("A stack for your sleep
 * goal"). It names the goal only: never a symptom, and never "Are you…?".
 *
 * `bundle` is a Session Stack's slug, or null. It shows on the screen only once
 * that Stack is on sale (priced and in stock), so pointing a goal at a Stack
 * that isn't ready yet is safe.
 *
 * `amp` is how Amp looks on the goal's screen.
 */
export type GoalTrack = 'performance' | 'wellbeing'

export interface GoalSetup {
  slug: string
  goal: Goal
  name: string
  track: GoalTrack
  bundle: string | null
  amp: 'calm' | 'charged' | 'watching'
  /** The Amp Consult's nearest goal tile, ticked by `/consult?goal={slug}`. */
  consult: ConsultGoal
}

export const GOAL_SETUP: readonly GoalSetup[] = [
  // ── Performance ──
  { slug: 'muscle',      goal: 'muscle',      name: 'muscle',             track: 'performance', bundle: 'leg-day-loading', amp: 'charged', consult: 'performance' },
  { slug: 'lean',        goal: 'cutting',     name: 'lean',               track: 'performance', bundle: null,              amp: 'charged', consult: 'performance' },
  { slug: 'energy',      goal: 'energy',      name: 'energy',             track: 'performance', bundle: 'early-shift',     amp: 'charged', consult: 'energy' },
  { slug: 'performance', goal: 'performance', name: 'performance',        track: 'performance', bundle: 'game-day',        amp: 'charged', consult: 'performance' },
  { slug: 'recovery',    goal: 'recovery',    name: 'recovery',           track: 'performance', bundle: 'wind-down-sunday', amp: 'calm', consult: 'sleep' },
  { slug: 'mass',        goal: 'bulking',     name: 'mass',               track: 'performance', bundle: null,              amp: 'charged', consult: 'performance' },
  { slug: 'hydration',   goal: 'hydration',   name: 'hydration',          track: 'performance', bundle: 'game-day',        amp: 'watching', consult: 'performance' },
  { slug: 'health',      goal: 'health',      name: 'health',             track: 'performance', bundle: null,              amp: 'calm', consult: 'allround' },
  // ── Everyday ──
  { slug: 'sleep',           goal: 'sleep-better',    name: 'sleep',                track: 'wellbeing', bundle: 'wind-down-sunday', amp: 'calm', consult: 'sleep' },
  { slug: 'stress',          goal: 'less-stress',     name: 'stress',               track: 'wellbeing', bundle: 'deadline-week',    amp: 'calm', consult: 'sleep' },
  { slug: 'focus',           goal: 'focus',           name: 'focus',                track: 'wellbeing', bundle: null,               amp: 'watching', consult: 'focus' },
  { slug: 'immune',          goal: 'immune',          name: 'immune support',       track: 'wellbeing', bundle: null,               amp: 'calm', consult: 'allround' },
  { slug: 'skin-hair-nails', goal: 'skin-hair-nails', name: 'skin, hair and nails', track: 'wellbeing', bundle: null,               amp: 'calm', consult: 'allround' },
  { slug: 'gut',             goal: 'gut-health',      name: 'gut health',           track: 'wellbeing', bundle: null,               amp: 'calm', consult: 'allround' },
  { slug: 'menopause',       goal: 'menopause',       name: 'menopause support',    track: 'wellbeing', bundle: null,               amp: 'calm', consult: 'allround' },
]

const BY_KEY = new Map<string, GoalSetup>()
for (const g of GOAL_SETUP) {
  BY_KEY.set(g.slug, g)
  BY_KEY.set(g.goal, g)
}

/** The goal a link names, by its public slug or the quiz's own id; null when it names none we know. */
export function goalSetupFor(raw: string | null | undefined): GoalSetup | null {
  if (!raw) return null
  return BY_KEY.get(raw.trim().toLowerCase()) ?? null
}

/** The public slug for one of the quiz's goal ids (`cutting` → `lean`). */
export function goalSlugOf(goal: string | null | undefined): string | null {
  return goalSetupFor(goal)?.slug ?? null
}

/** The goal's chip label in the quiz ("Build muscle", "Sleep better"). */
export function goalLabelOf(setup: GoalSetup): string {
  return [...GOALS_DATA, ...WELLBEING_DATA].find((g) => g.id === setup.goal)?.label ?? setup.name
}

/** `/quiz?goal={slug}`: the goal's own screen. */
export function goalLandingHref(slug: string): string {
  return `/quiz?goal=${encodeURIComponent(slug)}`
}

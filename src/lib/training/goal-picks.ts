/**
 * What they're after: several goals, in the order they picked them. The first
 * leads the plan and the rest fit round it. Pure; safe in the browser.
 *
 *   get stronger, build muscle   the first sets the main lifts, the second the
 *                                smaller ones
 *   get fitter, get lean         a circuit in the week (every other session when
 *                                it's the first pick)
 *   train for a sport            a circuit in the week
 *   move better                  ten minutes of mobility after every session, or
 *                                mobility sessions when it's the only pick
 *   run more                     opens the running step: the runs come from the
 *                                running plan (`./run`)
 *
 * No goals is a choice too ("build me something balanced"). A plan from before
 * there was a list has no `goals`, only `focus`, and builds the way it did.
 */
import type { Exercise, Focus, GoalPick, TrainingPrefs } from './types'

export const GOAL_PICKS: GoalPick[] = ['stronger', 'muscle', 'run', 'fitter', 'lean', 'move', 'sport', 'other']

const FOCUS_OF: Record<GoalPick, Focus> = {
  stronger: 'strength',
  muscle: 'muscle',
  run: 'endurance',
  fitter: 'fitness',
  lean: 'fitness',
  move: 'mobility',
  sport: 'allround',
  other: 'allround',
}

/** `focus`, kept for plans and code from before the list: the first goal's. */
export const focusOf = (goals: readonly GoalPick[]): Focus => (goals.length ? FOCUS_OF[goals[0]] : 'allround')

/** The list for a setup that only has a focus. */
const PICKS_OF: Record<Focus, GoalPick[]> = { strength: ['stronger'], muscle: ['muscle'], fitness: ['fitter'], endurance: ['run'], mobility: ['move'], allround: [] }
export const goalsOf = (prefs: Pick<TrainingPrefs, 'focus' | 'goals'>): GoalPick[] => prefs.goals ?? PICKS_OF[prefs.focus]

type Has = Pick<TrainingPrefs, 'focus' | 'goals'>
const lifting = (goals: readonly GoalPick[]) => goals.filter((g) => g === 'stronger' || g === 'muscle').map((g) => FOCUS_OF[g])

/** The focus that sets one exercise's sets, reps and rest: the goal it's there for. */
export function focusFor(ex: Pick<Exercise, 'role'>, prefs: Has): Focus {
  const goals = prefs.goals
  if (!goals) return prefs.focus
  if (ex.role === 'mobility') return 'mobility'
  const lifts = lifting(goals)
  const rest = goals.filter((g) => g !== 'move' && g !== 'stronger' && g !== 'muscle')
  // With no lifting goal: circuits' numbers for fitter and lean, a balance for a runner's gym day.
  const base: Focus = lifts[0] ?? (rest.length ? (rest[0] === 'run' ? 'allround' : FOCUS_OF[rest[0]]) : goals.length ? 'mobility' : 'allround')
  if (ex.role === 'compound') return base
  if (ex.role === 'conditioning') return goals.some((g) => g === 'fitter' || g === 'lean' || g === 'sport') ? 'fitness' : base
  return lifts[1] ?? base
}

/** Every session is mobility: it's all they picked. */
export function onlyMobility(prefs: Has): boolean {
  return prefs.goals ? prefs.goals.length === 1 && prefs.goals[0] === 'move' : prefs.focus === 'mobility'
}

/** Ten minutes of mobility after every session. */
export const MOBILITY_MINUTES = 10
export const addsMobility = (prefs: Has): boolean => Boolean(prefs.goals?.includes('move')) && !onlyMobility(prefs)

/** After the runs, when running and moving better are what they're after and nothing's lifted for its own sake. */
export const mobilityAfterRuns = (prefs: Has): boolean => addsMobility(prefs) && Boolean(prefs.goals?.includes('run')) && !lifting(prefs.goals ?? []).length

/** Which of the week's `n` sessions are circuits, by place in the week. */
export function circuits(prefs: Has, n: number): number[] {
  const every = Array.from({ length: n }, (_, i) => i)
  if (!prefs.goals) {
    // Fitness: every other session. Endurance: one a week once there are three.
    if (prefs.focus === 'fitness' && n >= 2) return every.filter((i) => i % 2 === 1)
    return prefs.focus === 'endurance' && n >= 3 ? [n - 1] : []
  }
  const g = prefs.goals
  if (n < 2 || !g.some((x) => x === 'fitter' || x === 'lean' || x === 'sport')) return []
  return g[0] === 'fitter' || g[0] === 'lean' ? every.filter((i) => i % 2 === 1) : [n - 1]
}

/** A list from outside, made safe: known goals, once each, in their order. */
export function normaliseGoals(raw: unknown): GoalPick[] | null {
  if (!Array.isArray(raw)) return null
  return [...new Set(raw.filter((g): g is GoalPick => GOAL_PICKS.includes(g as GoalPick)))]
}

/** What they typed for "Something else": a short line, for them and their trainer to read. Never sent to AI. */
export const GOAL_NOTE_MAX = 80
export function normaliseGoalNote(raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  const t = raw.replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, GOAL_NOTE_MAX)
  return t || null
}

/** Tapping a goal: on at the end of the list, or off, and the rest close up. */
export const toggleGoal = (goals: readonly GoalPick[], g: GoalPick): GoalPick[] => (goals.includes(g) ? goals.filter((x) => x !== g) : [...goals, g])

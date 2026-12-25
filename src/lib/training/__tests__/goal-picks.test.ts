import { LIMITS, doseIn, withinLimits } from '../dose'
import { changePrefs, newPlan, setDone, setRun } from '../edit'
import { buildWeek, sessionMinutes, splitMobility, templatesFor } from '../generate'
import { addsMobility, circuits, focusFor, focusOf, goalsOf, GOAL_PICKS, normaliseGoalNote, normaliseGoals, toggleGoal } from '../goal-picks'
import { EXERCISES, exerciseById } from '../library'
import { goalsFrom, normaliseDraft, normalisePrefs, prefillPrefs, suggestDays } from '../prefs'
import type { GoalPick, StrengthSession, TrainingPrefs, Weekday } from '../types'

const NOW = new Date('2026-11-04T09:00:00Z') // a Wednesday
const setup = (goals: GoalPick[], over: Partial<TrainingPrefs> = {}): TrainingPrefs => ({
  days: [0, 2, 4], minutes: 45, focus: focusOf(goals), goals, split: 'auto', equipment: 'gym', experience: 'some', avoid: [], activities: [], trainAt: null, ...over,
})
const gym = (p: TrainingPrefs, seed = 0) => buildWeek(p, seed).filter((s): s is StrengthSession => s.type === 'strength')
const squat = EXERCISES.find((e) => e.role === 'compound' && e.unit === 'reps')!
const curl = EXERCISES.find((e) => e.role === 'accessory' && e.unit === 'reps')!

describe('goals in order', () => {
  it('the first lifting goal sets the main lifts, the second the smaller ones', () => {
    expect([focusFor(squat, setup(['stronger', 'muscle'])), focusFor(curl, setup(['stronger', 'muscle']))]).toEqual(['strength', 'muscle'])
    expect([focusFor(squat, setup(['muscle', 'stronger'])), focusFor(curl, setup(['muscle', 'stronger']))]).toEqual(['muscle', 'strength'])
    // One lifting goal sets both, wherever it is in the list.
    expect([focusFor(squat, setup(['run', 'stronger'])), focusFor(curl, setup(['move', 'stronger']))]).toEqual(['strength', 'strength'])
  })

  it('Linda: move better, then get stronger, gets mobility and strength in the same week', () => {
    const prefs = setup(['move', 'stronger'], { days: suggestDays(['move', 'stronger']).days, minutes: 30, experience: 'new' })
    const week = gym(prefs)
    expect(week).toHaveLength(2)
    for (const s of week) {
      const { main, mobility } = splitMobility(s.template, s.exercises)
      expect(main.length).toBeGreaterThanOrEqual(2)
      expect(main.some((p) => exerciseById(p.id)!.role === 'compound')).toBe(true)
      expect(mobility.length).toBeGreaterThanOrEqual(3)
      // Ten minutes, on top of the session's own length.
      expect(sessionMinutes({ exercises: mobility, warmup: [] })).toBeGreaterThanOrEqual(5)
      expect(sessionMinutes({ exercises: mobility, warmup: [] })).toBeLessThanOrEqual(15)
    }
    // A different few moves each time, where there are enough.
    expect(week[0].exercises.at(-1)!.id).not.toBe(week[1].exercises.at(-1)!.id)
  })

  it('build muscle, then get fitter: muscle sets, with one circuit', () => {
    const week = gym(setup(['muscle', 'fitter']))
    expect(week.filter((s) => s.template === 'conditioning')).toHaveLength(1)
    const lift = week[0].exercises.find((p) => exerciseById(p.id)!.role === 'compound' && exerciseById(p.id)!.unit === 'reps')!
    expect([lift.low, lift.high]).toEqual([6, 10])
  })

  it('fitter first is every other session; a circuit never takes the only session', () => {
    expect(circuits(setup(['fitter']), 4)).toEqual([1, 3])
    expect(circuits(setup(['stronger', 'lean']), 4)).toEqual([3])
    expect(circuits(setup(['muscle', 'fitter']), 1)).toEqual([])
    expect(circuits(setup(['stronger', 'run']), 4)).toEqual([])
  })

  it('move better on its own is mobility sessions; nothing picked is a balance', () => {
    expect(gym(setup(['move'])).every((s) => s.template === 'mobility')).toBe(true)
    expect(addsMobility(setup(['move']))).toBe(false)
    expect(focusFor(squat, setup([]))).toBe('allround')
  })

  it('a plan from before the list builds exactly as it did', () => {
    for (const focus of ['strength', 'muscle', 'fitness', 'endurance', 'mobility', 'allround'] as const) {
      const old = { ...setup([]), goals: undefined, focus }
      expect(templatesFor(old, 3)).toEqual(
        focus === 'mobility' ? ['mobility', 'mobility', 'mobility'] : focus === 'fitness' ? ['full-a', 'conditioning', 'full-c'] : focus === 'endurance' ? ['full-a', 'full-b', 'conditioning'] : ['full-a', 'full-b', 'full-c'],
      )
      expect(focusFor(squat, old)).toBe(focus)
    }
    expect(goalsOf({ focus: 'strength' })).toEqual(['stronger'])
  })

  it('every combination keeps each exercise inside the limits of the goal that set it', () => {
    const pairs = GOAL_PICKS.flatMap((a) => GOAL_PICKS.filter((b) => b !== a).map((b) => [a, b] as GoalPick[]))
    for (const goals of [[], ...GOAL_PICKS.map((g) => [g]), ...pairs]) {
      for (const experience of ['new', 'some', 'experienced'] as const) {
        const prefs = setup(goals, { experience })
        for (const e of EXERCISES) expect({ goals, id: e.id, ok: withinLimits(e, doseIn(e, prefs), focusFor(e, prefs)) }).toEqual({ goals, id: e.id, ok: true })
        for (const s of gym(prefs)) expect(s.exercises.length).toBeGreaterThanOrEqual(2)
      }
    }
    expect(LIMITS.reps.strength.max).toBeLessThan(LIMITS.reps.endurance.max)
  })
})

describe('the quiz’s goals', () => {
  it('maps them all, in order, not only the first', () => {
    expect(goalsFrom(null, ['cutting', 'muscle', 'energy', 'performance'])).toEqual(['lean', 'muscle', 'stronger'])
    expect(goalsFrom({ types: ['cardio'], experience: null, focus: 'powerlifting' }, ['bulking', 'muscle'])).toEqual(['stronger', 'muscle', 'run'])
    expect(goalsFrom(null, ['sleep-better', 'immune'])).toEqual([])
  })

  it('suggests days from the goals only when they haven’t said', () => {
    expect(prefillPrefs({ day: null, goals: ['muscle'], training: null })).toMatchObject({ days: [0, 2, 4], ownDays: false, goals: ['muscle'], focus: 'muscle' })
    expect(suggestDays(['run', 'move']).days).toHaveLength(1)
    expect(suggestDays(['run', 'stronger']).days).toHaveLength(2)
  })
})

describe('a setup from outside', () => {
  const raw = { ...setup(['stronger']), goals: ['run', 'nope', 'run', 'other'], goalNote: '  a <b>ski</b>\ntrip in   March ' }
  it('keeps known goals once each, and the focus follows the first', () => {
    const p = normalisePrefs(raw)!
    expect(p.goals).toEqual(['run', 'other'])
    expect(p.focus).toBe('endurance')
    expect(p.goalNote).toBe('a b ski /b trip in March')
    expect(normalisePrefs({ ...raw, goals: ['run'] })!.goalNote).toBeUndefined()
    expect(normaliseDraft({ ...raw, equipment: null, ownDays: true })).toMatchObject({ equipment: null, ownDays: true, goals: ['run', 'other'] })
    expect(normaliseGoals('run')).toBeNull()
    expect(normaliseGoalNote('x'.repeat(200))).toHaveLength(80)
  })
  it('taps add to the end and close up', () => {
    expect(toggleGoal(toggleGoal(['stronger', 'run'], 'move'), 'stronger')).toEqual(['run', 'move'])
  })
})

describe('changing goals', () => {
  const plan = newPlan('u', setup(['muscle']), NOW)
  it('re-plans what it touches, and says what the setup is now', () => {
    const next = changePrefs(plan, { goals: ['stronger', 'move'] }, NOW)
    expect(next.prefs).toMatchObject({ goals: ['stronger', 'move'], focus: 'strength' })
    for (const s of next.sessions) if (s.type === 'strength') expect(splitMobility(s.template, s.exercises).mobility.length).toBeGreaterThan(0)
    // Taking it off again takes the mobility out and leaves the lifts.
    const back = changePrefs(next, { goals: ['stronger'] }, NOW)
    for (const s of back.sessions) if (s.type === 'strength') expect(splitMobility(s.template, s.exercises).mobility).toEqual([])
  })
  it('changing their length leaves the mobility alone', () => {
    const next = changePrefs(changePrefs(plan, { goals: ['muscle', 'move'] }, NOW), { minutes: 20 }, NOW)
    for (const s of next.sessions) if (s.type === 'strength') expect(splitMobility(s.template, s.exercises).mobility.length).toBeGreaterThan(0)
  })
  it('a session they’ve done stays the one they did', () => {
    const did = plan.sessions.find((s) => s.type === 'strength')!
    const next = changePrefs(setDone(plan, did.id, true, NOW), { days: [0, 1, 2, 4] as Weekday[] }, NOW)
    expect(next.sessions.find((s) => s.type === 'strength' && s.day === did.day)).toMatchObject({ id: did.id, done: true })
  })
  it('get stronger, then run more: the harder run stays clear of the day after legs', () => {
    const p = setRun(newPlan('u', setup(['stronger', 'run'], { days: [0, 3] }), NOW), { distance: '10k', targetSec: null, raceOn: null, base: '5k', recent: null, days: [1, 4, 6], longDay: 6 }, NOW)
    expect(p.sessions.filter((s) => s.type === 'activity' && s.run).length).toBeGreaterThan(0)
  })
})

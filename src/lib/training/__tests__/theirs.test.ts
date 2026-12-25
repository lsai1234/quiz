import { addActivity, addExercise, addOwnExercise, addSession, changePrefs, moveSession, removeExercise, removeSession, reorderExercises, rollWeek, rebuildWeek, setDone, setDose, swapExercise } from '../edit'
import { buildWeek } from '../generate'
import { normalisePrefs } from '../prefs'
import { ownName } from '../own-name'
import { trainingUserPrompt } from '../ai'
import { impactOf } from '../changes'
import { sessionSummary, sessionTitle } from '../view'
import type { StrengthSession, TrainingPlan, TrainingPrefs } from '../types'

const now = new Date('2026-12-21T09:00:00Z') // A Monday.
const prefs = (over: Partial<TrainingPrefs> = {}): TrainingPrefs => ({ days: [0, 2, 4], minutes: 45, focus: 'muscle', split: 'auto', equipment: 'gym', experience: 'some', avoid: [], activities: [], trainAt: null, ...over })
const planOf = (p = prefs()): TrainingPlan => ({ userId: 'u', prefs: p, sessions: buildWeek(p, 1), weekOf: '2026-12-21', seed: 1, source: 'rules', history: [], createdAt: now.toISOString(), updatedAt: now.toISOString() }) as unknown as TrainingPlan
const gym = (p: TrainingPlan) => p.sessions.filter((s): s is StrengthSession => s.type === 'strength')

describe('names of their own', () => {
  it('keeps one short line, with no markup or control characters', () => {
    expect(ownName('  Heavy\n day <b>x</b> ')).toBe('Heavy day b x /b')
    expect(ownName('a'.repeat(90))).toHaveLength(40)
    for (const bad of ['', '   ', '<>', '…', 7, null]) expect(ownName(bad)).toBeNull()
  })
})

describe('what’s in a session', () => {
  it('adds, orders, doses and removes, and leaves the rest alone', () => {
    let plan = planOf()
    const s = gym(plan)[0]
    const own = addOwnExercise(plan, 'Sled push', 'seconds', now)!
    plan = addExercise(own.plan, s.id, own.id, now)!
    expect(gym(plan)[0].exercises).toHaveLength(s.exercises.length + 1)
    expect(addExercise(plan, s.id, own.id, now)).toBeNull()
    expect(addExercise(plan, s.id, 'not-a-thing', now)).toBeNull()

    plan = setDose(plan, s.id, own.id, { sets: 40, low: 500, high: 2, restSec: 9999 }, now)!
    expect(gym(plan)[0].exercises.find((p) => p.id === own.id)).toMatchObject({ sets: 8, low: 120, high: 120, restSec: 600, mine: true })

    plan = reorderExercises(plan, s.id, [own.id], now)!
    expect(gym(plan)[0].exercises[0].id).toBe(own.id)
    expect(gym(plan)[0].exercises.slice(1).map((p) => p.id)).toEqual(s.exercises.map((p) => p.id))

    plan = removeExercise(plan, s.id, own.id, now)!
    expect(gym(plan)[0].exercises.map((p) => p.id)).toEqual(s.exercises.map((p) => p.id))
    expect(gym(plan).slice(1)).toEqual(gym(planOf()).slice(1))
  })

  it('the same name is the same exercise, kept once', () => {
    const a = addOwnExercise(planOf(), 'Sled push', 'reps', now)!
    const b = addOwnExercise(a.plan, 'sled  PUSH', 'reps', now)!
    expect(b.id).toBe(a.id)
    expect(b.plan.mine).toHaveLength(1)
  })

  it('swaps for anything when it’s their choice, and only the same movement when it isn’t', () => {
    const plan = planOf()
    const s = gym(plan)[0]
    const from = s.exercises[0].id
    const { plan: withOwn, id } = addOwnExercise(plan, 'Sled push', 'reps', now)!
    expect(swapExercise(withOwn, s.id, from, id, now)).toBeNull()
    expect(gym(swapExercise(withOwn, s.id, from, id, now, { any: true })!)[0].exercises[0].id).toBe(id)
    expect(swapExercise(withOwn, s.id, from, s.exercises[1].id, now, { any: true })).toBeNull()
  })

  it('what they added or set stays through a new focus, length and kit, and a rebuild says it goes', () => {
    let plan = planOf()
    const s = gym(plan)[0]
    const own = addOwnExercise(plan, 'Sled push', 'reps', now)!
    plan = setDose(addExercise(own.plan, s.id, own.id, now)!, s.id, own.id, { sets: 6 }, now)!
    for (const patch of [{ focus: 'strength' as const }, { minutes: 20 }, { equipment: 'bodyweight' as const }]) {
      const next = changePrefs(plan, patch, now)
      expect(gym(next)[0].exercises.find((p) => p.id === own.id)).toMatchObject({ sets: 6 })
    }
    expect(JSON.stringify(impactOf(plan, rebuildWeek(plan, now)))).toContain('Sled push')
  })
})

describe('sessions', () => {
  it('two on a day at most, one of them their own', () => {
    let plan = planOf()
    const a = addSession(plan, 0, { name: 'Heavy day' }, now)!
    plan = a.plan
    expect(plan.prefs).toMatchObject({ days: [0, 2, 4], twice: [0] })
    expect(sessionTitle(plan.sessions.find((s) => s.id === a.id)!)).toBe('Heavy day')
    expect(sessionSummary(plan.sessions.find((s) => s.id === a.id)!, plan.prefs)).toBe('Nothing in it yet')
    expect(addSession(plan, 0, { template: 'upper' }, now)).toBeNull()
    // Their own survives a new week.
    expect(rebuildWeek(plan, now).sessions.some((s) => s.id === a.id)).toBe(true)
    expect(new Set(rebuildWeek(plan, now).sessions.map((s) => s.id)).size).toBe(rebuildWeek(plan, now).sessions.length)
  })

  it('taking one out leaves the others exactly as they were', () => {
    const plan = planOf()
    const [a, b, c] = gym(plan)
    const next = removeSession(plan, b.id, now)
    expect(gym(next)).toEqual([a, c])
    expect(next.prefs.days).toEqual([0, 4])
  })

  it('this week only: Monday puts it back; every week: it lives there', () => {
    const plan = planOf()
    const s = gym(plan)[0]
    const week = moveSession(plan, s.id, 5, now, { scope: 'week' })
    expect(week.sessions.find((x) => x.id === s.id)).toMatchObject({ day: 5, movedFrom: 0 })
    expect(week.prefs.days).toEqual([0, 2, 4])
    expect(gym(rollWeek(week, new Date('2026-12-28T09:00:00Z'))).map((x) => x.day)).toEqual([0, 2, 4])
    // Undo is a move back, with nothing left behind.
    expect(moveSession(week, s.id, 0, now, { scope: 'week' }).sessions.find((x) => x.id === s.id)).toMatchObject({ day: 0, movedFrom: null })

    const always = moveSession(week, s.id, 5, now, { scope: 'always' })
    expect(always.prefs.days).toEqual([2, 4, 5])
    expect(gym(rollWeek(always, new Date('2026-12-28T09:00:00Z'))).map((x) => x.day)).toEqual([2, 4, 5])
  })

  it('onto a day that has one: both, or trade places', () => {
    const plan = planOf()
    const [a, b] = gym(plan)
    const both = moveSession(plan, a.id, 2, now, { scope: 'week', both: true })
    expect(gym(both).map((s) => s.day)).toEqual([2, 2, 4])
    expect(both.sessions.find((s) => s.id === b.id)!.movedFrom ?? null).toBeNull()
    const swapped = moveSession(plan, a.id, 2, now, { scope: 'week' })
    expect(swapped.sessions.find((s) => s.id === b.id)).toMatchObject({ day: 0, movedFrom: 2 })
  })

  it('finishing early ticks the session and only the sets they did', () => {
    const plan = planOf()
    const s = gym(plan)[0]
    expect(gym(setDone(plan, s.id, true, now, true))[0]).toMatchObject({ done: true, exercises: s.exercises.map(() => ({ doneSets: 0 })) })
  })
})

describe('any activity, any length', () => {
  it('takes theirs by name, several a day, and never sends the name to AI', () => {
    const p = normalisePrefs({ ...prefs(), activities: [{ day: 6, kind: 'other', name: 'Padel', minutes: 90 }, { day: 6, kind: 'other', name: 'Climbing', minutes: 7 }, { day: 6, kind: 'other', name: 'padel', minutes: 30 }, { day: 6, kind: 'other', minutes: 30 }] })!
    expect(p.activities).toEqual([{ day: 6, kind: 'other', name: 'Padel', minutes: 90 }, { day: 6, kind: 'other', name: 'Climbing', minutes: 7 }])
    const plan = addActivity(planOf(), p.activities[0], now)
    const s = plan.sessions.find((x) => x.type === 'activity' && x.name === 'Padel')!
    expect(sessionTitle(s)).toBe('Padel')
    expect(trainingUserPrompt(p, [])).not.toMatch(/padel|climbing/i)
    const week = moveSession(plan, s.id, 5, now, { scope: 'week' })
    expect(rollWeek(week, new Date('2026-12-28T09:00:00Z')).sessions.find((x) => x.id === s.id)?.day).toBe(6)
    expect(removeSession(plan, s.id, now).prefs.activities).toEqual([])
  })

  it('a length of their own, and a different one on some days', () => {
    const p = normalisePrefs({ ...prefs(), minutes: 52, minutesOn: { 0: 20, 2: 52, 3: 90, 4: 9999 } })!
    expect(p.minutes).toBe(52)
    expect(p.minutesOn).toEqual({ 0: 20 })
    expect(normalisePrefs({ ...prefs(), minutes: 5 })).toBeNull()
    const sizes = gym(planOf(prefs({ minutes: 90, minutesOn: { 0: 20 } }))).map((s) => s.exercises.length)
    expect(sizes[0]).toBeLessThan(sizes[1])
    expect(gym(planOf(prefs({ minutes: 90 })))[1].exercises.length).toBeGreaterThan(gym(planOf(prefs({ minutes: 60 })))[1].exercises.length)
  })
})

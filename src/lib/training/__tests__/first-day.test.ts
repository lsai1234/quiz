import { newPlan, rollWeek } from '../edit'
import { missedSessions, neverPlanned } from '../missed'
import { withSet } from '../progress'
import { normaliseDraft } from '../prefs'
import { progressOf } from '../view'
import type { TrainingPrefs } from '../types'

const prefs: TrainingPrefs = { equipment: 'gym', experience: 'some', focus: 'muscle', minutes: 45, days: [0, 2, 4, 5], split: 'auto', avoid: [], activities: [], trainAt: null }
// Built on a Thursday, for a Monday, Wednesday, Friday and Saturday week, with the usual Sunday walk.
const thursday = new Date('2026-12-10T10:00:00Z')
const plan = newPlan('u', prefs, thursday)

describe('a plan built part-way through a week', () => {
  it('never says an earlier day was missed', () => {
    expect(plan.sessions.filter((s) => neverPlanned(plan, s)).map((s) => s.day)).toEqual([0, 2])
    expect(missedSessions(plan, 3, plan.weekOf)).toEqual([])
    expect(progressOf(plan)).toMatchObject({ done: 0, planned: 3 })
  })

  it('still notices one missed after that, and every day the week after', () => {
    expect(missedSessions(plan, 5, plan.weekOf).map((s) => s.day)).toEqual([4])
    const next = rollWeek(plan, new Date('2026-12-16T10:00:00Z'))
    expect(next.history[0]).toMatchObject({ done: 0, planned: 3 })
    expect(missedSessions(next, 1, next.weekOf).map((s) => s.day)).toEqual([0])
    expect(progressOf(next).planned).toBe(5)
  })
})

describe('logging a set at a time', () => {
  it('keeps each set and works out the best', () => {
    let p = withSet(plan, 'back-squat', '2026-12-10', 1, { weightKg: 60, reps: 8 })
    p = withSet(p, 'back-squat', '2026-12-10', 2, { weightKg: 70, reps: 5 })
    p = withSet(p, 'back-squat', '2026-12-10', 3, { weightKg: 65, reps: 6 })
    expect(p.log!['back-squat']).toHaveLength(1)
    expect(p.log!['back-squat'][0]).toMatchObject({ weightKg: 70, reps: 5, sets: [{ weightKg: 60, reps: 8 }, { weightKg: 70, reps: 5 }, { weightKg: 65, reps: 6 }] })
  })
})

describe('a setup left part-way', () => {
  it('keeps what they chose and leaves the rest to choose', () => {
    const d = normaliseDraft({ ...prefs, equipment: null, experience: null })!
    expect(d).toMatchObject({ days: [0, 2, 4, 5], equipment: null, experience: null })
    expect(normaliseDraft('nope')).toBeNull()
  })
})

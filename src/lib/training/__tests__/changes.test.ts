import { changePrefs, newPlan, swapExercise, trainerEdit } from '../edit'
import { alternativesFor } from '../generate'
import { CHANGES_KEEP, impactOf, logChange, needsConfirm } from '../changes'
import { exerciseById } from '../library'
import type { StrengthSession, TrainingPlan, TrainingPrefs } from '../types'

/**
 * Plan changes, made clear: what a change keeps and what it replaces is worked
 * out before it's made, and a change that builds a new week, or would replace
 * something the member or their trainer chose, is shown first.
 */

const base: TrainingPrefs = { days: [0, 2, 4], minutes: 45, focus: 'muscle', split: 'auto', equipment: 'gym', experience: 'some', avoid: [], activities: [], trainAt: null }
const NOW = new Date('2026-11-04T09:00:00Z')
const strength = (p: TrainingPlan) => p.sessions.filter((s): s is StrengthSession => s.type === 'strength')

/** A plan with one of their own swaps and one of the trainer's changes. */
function chosen(): { plan: TrainingPlan; swappedTo: string; trainerOn: string } {
  let plan = newPlan('u1', base, NOW, 0)
  const s = strength(plan)[0]
  const from = s.exercises[0].id
  const others = s.exercises.map((x) => x.id)
  // One an upper/lower week wouldn't pick for itself: an exercise the new week has anyway isn't lost.
  const picked = new Set(strength(changePrefs(plan, { split: 'upper-lower' }, NOW)!).flatMap((x) => x.exercises.map((e) => e.id)))
  const to = alternativesFor(from, plan.prefs, others).find((x) => !picked.has(x.id))!.id
  plan = swapExercise(plan, s.id, from, to, NOW)!
  plan = { ...plan, sessions: plan.sessions.map((x) => (x.id === s.id && x.type === 'strength' ? { ...x, exercises: x.exercises.map((e) => (e.id === to ? { ...e, swapped: true } : e)) } : x)) }
  const t = strength(plan)[1]
  const trainerOn = t.exercises[0].id
  plan = trainerEdit(plan, { sessionId: t.id, exerciseId: trainerOn, sets: 4 }, { name: 'Sam', reason: 'More volume', at: NOW.toISOString() }, NOW)!
  return { plan, swappedTo: to, trainerOn }
}

describe('what a change does, before it’s made', () => {
  it('a new split builds a new week, and names what they and the trainer chose that would go', () => {
    const { plan, swappedTo, trainerOn } = chosen()
    const impact = impactOf(plan, changePrefs(plan, { split: 'upper-lower' }, NOW))
    expect(impact.rebuilds).toBe(true)
    expect(needsConfirm(impact)).toBe(true)
    const names = impact.lost.map((l) => `${l.by}:${l.name}`)
    expect(names).toContain(`you:${exerciseById(swappedTo)!.name}`)
    expect(names).toContain(`trainer:${exerciseById(trainerOn)!.name}`)
    expect(impact.lost.find((l) => l.by === 'trainer')?.trainer).toBe('Sam')
  })

  it('a longer session keeps the exercises, so it just happens', () => {
    const plan = newPlan('u1', base, NOW, 0)
    const impact = impactOf(plan, changePrefs(plan, { minutes: 60 }, NOW))
    expect(impact.rebuilds).toBe(false)
    expect(impact.lost).toEqual([])
    expect(needsConfirm(impact)).toBe(false)
  })

  it('rebuilding the week replaces everything, chosen ones named', () => {
    const { plan } = chosen()
    const impact = impactOf(plan, null)
    expect(impact).toMatchObject({ rebuilds: true, kept: 0 })
    expect(impact.lost).toHaveLength(2)
  })

  it('a plan nobody changed rebuilds without anything named', () => {
    const plan = newPlan('u1', base, NOW, 0)
    expect(impactOf(plan, null).lost).toEqual([])
  })
})

describe('what’s changed', () => {
  it('keeps the newest first, and only so many', () => {
    let plan = newPlan('u1', base, NOW, 0)
    for (let i = 0; i < CHANGES_KEEP + 5; i++) plan = logChange(plan, { by: 'you', text: `change ${i}` }, new Date(NOW.getTime() + i * 1000))
    expect(plan.changes).toHaveLength(CHANGES_KEEP)
    expect(plan.changes![0].text).toBe(`change ${CHANGES_KEEP + 4}`)
  })

  it('says who made a change', () => {
    const plan = logChange(newPlan('u1', base, NOW, 0), { by: 'trainer', name: 'Sam', text: 'Changed Bench press: more volume' }, NOW)
    expect(plan.changes![0]).toMatchObject({ by: 'trainer', name: 'Sam', at: NOW.toISOString() })
  })
})

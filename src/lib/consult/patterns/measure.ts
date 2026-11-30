/**
 * The consult's own answers, read as trait evidence, so the pattern engine
 * never asks again what the core scenes already know: sleep hours, the
 * afternoon, caffeine, the plate, protein, training, aches, daylight, age.
 *
 * Pure.
 */

import type { ConsultAnswers } from '../types'
import { caffeineCount, sleepHours } from '../reactions'
import { countsByType, sessionsPerWeek } from '../training'
import { readPlate } from '../plate'
import { measuredProtein } from '../protein'
import type { Measured, Who } from './engine'
import type { TraitId } from './traits'

const m = (trait: TraitId, high: boolean, w: 1 | 2 | 3, from: string): Measured => ({ trait, high, w, from })

/** Weekend sessions versus weekday ones, from a week laid out day by day. */
function weekendHeavy(a: ConsultAnswers): boolean | null {
  const t = a.training
  if (!t || t.mode !== 'days' || t.days.length !== 7) return null
  const weekday = t.days.slice(0, 5).reduce((n, d) => n + d.length, 0)
  const weekend = t.days.slice(5).reduce((n, d) => n + d.length, 0)
  if (weekday + weekend === 0) return null
  return weekend >= 2 && weekend > weekday
}

export function measure(a: ConsultAnswers): Measured[] {
  const out: Measured[] = []

  if (a.sleep) {
    const hours = sleepHours(a.sleep)
    if (hours < 6) out.push(m('sleep-short', true, 3, 'your sleep window'))
    else if (hours < 7) out.push(m('sleep-short', true, 2, 'your sleep window'))
    else if (hours >= 7.5) out.push(m('sleep-short', false, 3, 'your sleep window'))
    if (a.sleep.quality === 'broken') out.push(m('sleep-broken', true, 2, 'how well you sleep'))
    if (a.sleep.quality === 'restful') out.push(m('sleep-broken', false, 2, 'how well you sleep'))
  }

  if (a.energy !== null) {
    if (a.energy <= 4) out.push(m('afternoon-dip', true, 3, 'your afternoon energy'))
    else if (a.energy >= 7) out.push(m('afternoon-dip', false, 2, 'your afternoon energy'))
  }
  if (a.energyCurve?.preset === 'dip-3pm') out.push(m('afternoon-dip', true, 2, 'the shape of your day'))
  if (a.energyCurve?.preset === 'steady') out.push(m('afternoon-dip', false, 1, 'the shape of your day'))

  if (a.caffeine) {
    const cups = caffeineCount(a.caffeine)
    if (cups >= 4) out.push(m('caffeine-high', true, 3, 'your caffeine'))
    else if (cups <= 1) out.push(m('caffeine-high', false, 3, 'your caffeine'))
  }

  if (a.plate && a.plate.length) {
    const read = readPlate(a.plate)
    out.push(m('plant-based', read.plantBased, 3, 'what you eat most weeks'))
    out.push(m('no-oily-fish', read.noOilyFish, 3, 'what you eat most weeks'))
  }

  const protein = measuredProtein(a)
  if (protein) {
    const short = protein.verdict === 'big-gap' || protein.verdict === 'small-gap'
    out.push(m('protein-low', short, protein.verdict === 'small-gap' ? 2 : 3, 'the protein check'))
  }

  if (a.training) {
    const sessions = sessionsPerWeek(a.training)
    const hard = a.intensity === 'hard'
    if (sessions >= 5 || (sessions >= 4 && hard)) out.push(m('training-load', true, 3, 'your training week'))
    else if (sessions >= 4 || (sessions >= 3 && hard)) out.push(m('training-load', true, 2, 'your training week'))
    else if (sessions <= 2) out.push(m('training-load', false, 2, 'your training week'))
    const weekend = weekendHeavy(a)
    if (weekend !== null) out.push(m('weekend-spikes', weekend, 3, 'your training week'))
    // Nobody is "quiet in the week" if they don't train in it at all and don't at weekends either.
    if (countsByType(a.training).sport + countsByType(a.training).gym + countsByType(a.training).cardio === 0) out.push(m('weekend-spikes', false, 2, 'your training week'))
  }
  if (a.aim) out.push(m('strength-goal', a.aim === 'muscle' || a.aim === 'strength', 3, 'what you train for'))

  if (a.body) {
    const joints = a.body.some((b) => b === 'knees' || b === 'hips' || b === 'lower-back' || b === 'other-joints')
    out.push(m('joint-aches', joints, joints ? 3 : 2, 'the body map'))
  }
  if (a.changes) {
    const harder = a.changes.includes('getting-about') || a.changes.includes('strength')
    out.push(m('getting-about-harder', harder, harder ? 3 : 1, 'what’s got harder'))
  }

  if (a.daylight) {
    const w = a.daylight === 'hardly' || a.daylight === 'daily' ? 3 : 2
    out.push(m('sun-skin-low', a.daylight === 'hardly' || a.daylight === 'some', w, 'how often you’re outside'))
  }

  if (a.age) out.push(m('age-older', a.age === '55-64' || a.age === '65-plus', 3, 'your age'))
  if (a.symptoms?.includes('low-appetite')) out.push(m('eating-less', true, 2, 'what you told the safety check'))

  return out
}

/** Who the questions are for. */
export function whoFrom(a: ConsultAnswers): Who {
  return { trains: sessionsPerWeek(a.training) > 0, female: a.sex === 'female', age: a.age }
}

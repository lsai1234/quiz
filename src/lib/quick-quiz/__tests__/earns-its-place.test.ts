/**
 * Every question has to change the box for somebody, or it goes.
 *
 * 1,500 made-up people take the Quick quiz over the founders' own product list
 * (docs/rosters/chrgd-roster.csv, made-up prices). Then each answer is changed,
 * one at a time, and we count how many people's products change with it. A
 * question under the line below isn't earning its screen: drop it, or fold it
 * into another. "How many days?" is here because it sets amounts, not products.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { tidyProduct } from '@/lib/catalogue/tidy'
import { defaultAnswers } from '@/lib/quiz-answers'
import { buildStackBlueprint } from '@/lib/stack-blueprint/factory'
import { parseRosterCsv } from '@/lib/supplier/roster-csv'
import { rosterRowToProduct } from '@/lib/supplier/roster-import'
import type { AgeBracket, Goal, HealthDataConsent, QuizAnswers } from '@/lib/types'
import type { CircuitFlag } from '@/lib/consult/types'
import { AGES, MEALS, SLEEP_OPTIONS, TAKES } from '../copy'
import { MIN_FOR_GOAL, avoidOptions, healthResult, quickPatch, quickSteps, thinGoals, type AvoidId, type QuickAnswers, type WeekId } from '../quiz'
import { ALL_GOALS } from '@/lib/types'

const PRODUCTS = parseRosterCsv(readFileSync(join(process.cwd(), 'docs/rosters/chrgd-roster.csv'), 'utf8')).rows.map((row, i) => {
  const product = rosterRowToProduct(row, null).product
  const price = 12 + ((i * 7) % 24)
  return tidyProduct({ ...product, basePrice: price, variants: product.variants.map((v) => ({ ...v, price, available: true })) })
})
const GOALS = ALL_GOALS.filter((g) => !thinGoals([g], PRODUCTS).length)
const { offer: AVOID } = avoidOptions(PRODUCTS)
const YES = { accepted: true, version: 1, at: '2026-12-25T10:00:00.000Z' } as unknown as HealthDataConsent
const FLAGS: CircuitFlag[] = ['blood-thinners', 'weight-meds', 'shellfish']
const WEEKS: WeekId[][] = [['none'], ['gym'], ['running'], ['classes'], ['gym', 'running']]

interface Person {
  goals: Goal[]
  sleep: string
  quick: QuickAnswers
  meals: string
  age: AgeBracket
  flag: CircuitFlag | null
}

let seed = 20261225
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
const one = <T,>(list: readonly T[]): T => list[Math.floor(rnd() * list.length)]
const ages = AGES.flatMap((a) => (a.id === 'under-18' ? [] : [a.id]))

function person(): Person {
  const goals: Goal[] = []
  while (goals.length < 1 + Math.floor(rnd() * 3)) {
    const g = one(GOALS)
    if (!goals.includes(g)) goals.push(g)
  }
  return {
    goals,
    sleep: one(SLEEP_OPTIONS).id,
    quick: { week: one(WEEKS), days: 1 + Math.floor(rnd() * 6), avoid: rnd() < 0.7 ? [] : [one(AVOID)], takes: rnd() < 0.5 ? [] : [one(TAKES).id] },
    meals: one(MEALS).value,
    age: one(ages),
    flag: rnd() < 0.9 ? null : one(FLAGS),
  }
}

function picks(p: Person): string {
  const health = p.flag ? healthResult({ answer: 'some', flags: [p.flag], consent: YES }) : null
  const answers = {
    ...defaultAnswers,
    goals: p.goals,
    primaryGoal: p.goals[0],
    track: 'performance',
    diet: p.meals,
    ageBracket: p.age,
    wellbeingAnswers: quickSteps(p.goals).includes('follow-up') ? { sleepQuality: p.sleep } : {},
    ...quickPatch(p.quick),
    ...(health && 'patch' in health ? health.patch : {}),
  } as QuizAnswers
  return buildStackBlueprint(answers, PRODUCTS).slots.map((s) => s.selectedProductId).sort().join()
}

const PEOPLE = Array.from({ length: 1500 }, person)
const BEFORE = PEOPLE.map(picks)

/** The share of people whose products change with any other answer to one question. */
function changes(others: (p: Person) => Person[], who: (p: Person) => boolean = () => true): number {
  let asked = 0
  let moved = 0
  PEOPLE.forEach((p, i) => {
    if (!who(p)) return
    asked++
    if (others(p).some((o) => picks(o) !== BEFORE[i])) moved++
  })
  return moved / asked
}

const withQuick = (p: Person, q: Partial<QuickAnswers>): Person => ({ ...p, quick: { ...p.quick, ...q } })

describe('every question in the Quick quiz earns its place', () => {
  it('has goals to offer, and enough products behind each', () => {
    expect(GOALS.length).toBeGreaterThanOrEqual(8)
    for (const g of GOALS) expect(PRODUCTS.filter((p) => p.goals.includes(g)).length).toBeGreaterThanOrEqual(MIN_FOR_GOAL)
  })

  it.each<[string, number, () => number]>([
    ['What do you want?', 0.5, () => changes((p) => [{ ...p, goals: [GOALS.find((g) => !p.goals.includes(g))!, ...p.goals.slice(1)] }])],
    ['Getting to sleep, or staying asleep?', 0.05, () => changes((p) => SLEEP_OPTIONS.map((s) => ({ ...p, sleep: s.id })), (p) => quickSteps(p.goals).includes('follow-up'))],
    ['What’s your week like?', 0.05, () => changes((p) => WEEKS.map((week) => withQuick(p, { week })))],
    ['Anything you avoid?', 0.5, () => changes((p) => [[], ...AVOID.map((a) => [a])].map((avoid) => withQuick(p, { avoid: avoid as AvoidId[] })))],
    ['Most of my meals are', 0.05, () => changes((p) => MEALS.map((m) => ({ ...p, meals: m.value })))],
    ['What do you already take?', 0.5, () => changes((p) => TAKES.map((t) => withQuick(p, { takes: [t.id] })))],
    ['Your age', 0.05, () => changes((p) => ages.map((age) => ({ ...p, age })))],
    ['Does any of this apply?', 0.3, () => changes((p) => [null, ...FLAGS].map((flag) => ({ ...p, flag })))],
  ])('%s changes the box for at least %d of people', (question, least, measure) => {
    const share = measure()
    if (process.env.SHOW_SHARES) console.log(question, share)
    expect(share).toBeGreaterThanOrEqual(least)
  })
})

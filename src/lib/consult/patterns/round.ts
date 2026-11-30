/**
 * The pattern round in the consult (phase 4): what's on screen, from the
 * answers alone, and what each tap does.
 *
 *   question   one of Amp's questions, with the bar that fills as Amp gets
 *              surer, the area map, the leads (after the turn), why it's
 *              asking, and the head-to-head when it's telling two lookalikes
 *              apart
 *   turn       once, after the gentle opening: what stands out, and what
 *              looks steady
 *   reveal     "this, not that, because…", what's worth settling, what it
 *              can't tell yet, and what it set aside
 *   helps      professional help first, then the habits, then on to the
 *              safety check and the stack
 *
 * The consult keeps the round's answers in `ConsultAnswers.patterns`; the
 * engine reads them with whatever the consult already knows (age, goals).
 * Pure: no React, no storage.
 */

import type { ConsultAnswers, ConsultGoal } from '../types'
import { sessionsPerWeek } from '../training'
import { AREAS, HABITS, SIGNPOSTS } from './sources'
import { COMPLAINTS } from './complaints'
import { PATTERN_BY_ID, type PatternId } from './patterns'
import { QUESTION_BY_ID, TRAINS_GATE, type QuestionDef } from './questions'
import { TRAIT_BY_ID, type TraitId } from './traits'
import { CHANCE, KNOWN, LIMITS, progressOf, settleQuestions, step, type Answer, type EngineInput, type PatternReading, type Step, type Who } from './engine'
import { verdict, type Verdict } from './verdict'
import { measure } from './measure'
import type { AreaId, ComplaintId, PatternDef, TraitDef } from './types'

/* ── The round's answers ────────────────────────────────────────────────── */

export interface PatternRound {
  /** Amp's questions and what was picked, in order. */
  answers: Answer[]
  /** "See my results" was tapped before Amp was done. */
  stopped: boolean
  /** The turn ("Two things stand out") has been seen. */
  turned: boolean
  /** "Settle it in 3": the pattern being settled, and how many of its questions are in. */
  settling: { id: PatternId; asked: number } | null
  /** What the person said to each finding. "Not quite" keeps it out of the stack. */
  feedback: Partial<Record<PatternId, 'right' | 'not-quite'>>
  /** On "What helps", past the reveal. */
  helps: boolean
  /** Finished: on to the rest of the consult. */
  done: boolean
  /** Close calls go the same way after a reload: the consult's id. */
  seed: string
}

export const newRound = (seed: string): PatternRound => ({ answers: [], stopped: false, turned: false, settling: null, feedback: {}, helps: false, done: false, seed })

const round = (a: ConsultAnswers): PatternRound => a.patterns ?? newRound('consult')

/** The questions "Settle it" asks for one pattern, at most. */
export const SETTLE_IN = 3

/* ── What the engine is told ────────────────────────────────────────────── */

/** What each goal is about, as the complaints behind it: their patterns are asked about first. */
const GOAL_COMPLAINTS: Record<ConsultGoal, ComplaintId[]> = {
  performance: ['strength', 'cramps', 'aches'],
  energy: ['tired', 'focus'],
  sleep: ['sleep', 'tired'],
  focus: ['focus', 'tired'],
  ageing: ['aches', 'strength', 'skin'],
  allround: [],
  weight: [],
}

export function goalFocus(goals: ConsultGoal[]): ComplaintId[] {
  return [...new Set(goals.flatMap((g) => GOAL_COMPLAINTS[g] ?? []))]
}

/**
 * Who the questions are for. Whether they train comes from the training week
 * when the consult asked it, otherwise from the round's own question, and is
 * unknown until then (training questions wait).
 */
export function whoOf(a: ConsultAnswers): Who {
  let trains: boolean | null = a.training ? sessionsPerWeek(a.training) > 0 : null
  if (trains === null) {
    const gate = round(a).answers.find((x) => x.q === TRAINS_GATE)
    if (gate) trains = gate.o !== 'not-at-the-moment'
  }
  return { trains, female: a.sex === 'female', age: a.age }
}

export function engineInput(a: ConsultAnswers): EngineInput {
  const r = round(a)
  return { measured: measure(a), answers: r.answers, who: whoOf(a), seed: r.seed, focus: goalFocus(a.goals) }
}

/* ── On screen ──────────────────────────────────────────────────────────── */

export interface Lead {
  id: PatternId
  name: string
  /** How sure Amp is, as 1–5 dots. */
  dots: number
  likely: boolean
}

export type AreaState = 'unseen' | 'seen' | 'stands-out' | 'steady'

export interface AreaCell {
  id: AreaId
  label: string
  state: AreaState
}

export interface HeadToHead {
  a: { id: PatternId; name: string }
  b: { id: PatternId; name: string }
  /** How much of the pair `a` has, 0–1. */
  share: number
}

/** A pattern's name, with the reason it's there, for "Why I'm asking". */
export interface Why {
  kind: 'opening' | 'mood' | 'split' | 'confirm' | 'more' | 'settle'
  /** The patterns it's about, by name, in the order the line mentions them. */
  names: string[]
}

export type RoundView =
  | {
      kind: 'question'
      question: QuestionDef
      why: Why | null
      headToHead: HeadToHead | null
      leads: Lead[]
      areas: AreaCell[]
      /** How far along, 0–1: fills as Amp gets surer, never backwards. */
      progress: number
      /** How many answered so far. */
      asked: number
      /** "See my results" is on offer. */
      canStop: boolean
      /** Settling one pattern: its name and how far through. */
      settling: { name: string; asked: number; of: number } | null
    }
  | { kind: 'turn'; leads: Lead[]; lookalikes: boolean; steady: string[]; progress: number }
  | { kind: 'reveal'; verdict: Verdict; feedback: PatternRound['feedback']; canKeepGoing: boolean; asked: number }
  | { kind: 'helps'; verdict: Verdict; signposts: { id: string; text: string }[]; habits: { id: string; text: string }[]; tests: { a: string; b: string; habit: string }[] }

/** Short names for the area map. */
const AREA_SHORT: Record<AreaId, string> = {
  'energy-sleep': 'Sleep',
  'mood-stress': 'Mood',
  'getting-ill': 'Illness',
  food: 'Food',
  drinks: 'Drinks',
  training: 'Training',
  joints: 'Joints',
  digestion: 'Digestion',
  skin: 'Skin',
  focus: 'Focus',
  daylight: 'Daylight',
  'life-stage': 'Life stage',
}

const def = (id: PatternId) => PATTERN_BY_ID[id] as PatternDef
const trait = (id: TraitId) => TRAIT_BY_ID[id] as TraitDef

/** Leads: what's in play, strongest first, three at most. */
export function leadsOf(patterns: PatternReading[]): Lead[] {
  return patterns
    .filter((r) => r.state !== 'ruled-out' && (r.state === 'likely' || r.chance >= CHANCE.possible))
    .sort((x, y) => y.chance - x.chance)
    .slice(0, 3)
    .map((r) => ({ id: r.id, name: def(r.id).name, dots: Math.max(1, Math.min(5, Math.round(r.chance * 5))), likely: r.state === 'likely' }))
}

/**
 * The area map: seen once anything in the area has been asked; standing out
 * where a lead's clues are; steady where it's been asked and nothing has.
 */
export function areasOf(s: Step, answers: Answer[]): AreaCell[] {
  const asked = new Set(answers.map((x) => QUESTION_BY_ID[x.q]?.area).filter(Boolean) as AreaId[])
  const hot = new Set<AreaId>()
  for (const lead of leadsOf(s.patterns)) {
    const p = def(lead.id)
    for (const c of [...p.must, ...(p.mustAny ?? []), ...p.backedBy]) {
      const value = s.traits[c.trait as TraitId].value
      if ((c.high ? value : -value) >= KNOWN) hot.add(trait(c.trait as TraitId).area)
    }
  }
  return AREAS.map((area) => ({
    id: area.id,
    label: AREA_SHORT[area.id],
    state: hot.has(area.id) ? 'stands-out' : asked.has(area.id) ? 'steady' : 'unseen',
  }))
}

/**
 * The lookalike pair a question is telling apart, if it is: both are leads
 * (a bar at 2% against 98% isn't a contest, and a pair from outside the leads
 * just puzzles), and the question asks one of their tells.
 */
function pairFor(q: QuestionDef, patterns: PatternReading[]): HeadToHead | null {
  const byId = new Map(patterns.map((r) => [r.id, r]))
  const leads = new Set<string>(leadsOf(patterns).map((l) => l.id))
  const touched = new Set(q.options.flatMap((o) => o.evidence.map((e) => e.trait as string)))
  let best: { pair: { a: PatternId; b: PatternId }; weight: number } | null = null
  for (const c of COMPLAINTS) for (const pair of c.pairs) {
    const a = byId.get(pair.a as PatternId)
    const b = byId.get(pair.b as PatternId)
    if (!a || !b || !leads.has(a.id) || !leads.has(b.id)) continue
    if (!pair.tells.some((t) => touched.has(t.trait))) continue
    const weight = a.chance + b.chance
    if (!best || weight > best.weight) best = { pair: { a: pair.a as PatternId, b: pair.b as PatternId }, weight }
  }
  if (!best) return null
  const a = byId.get(best.pair.a)!
  const b = byId.get(best.pair.b)!
  return { a: { id: a.id, name: def(a.id).name }, b: { id: b.id, name: def(b.id).name }, share: a.chance / (a.chance + b.chance) }
}

/** Why Amp is asking this one, in a few words, from what it's for. */
function whyOf(s: Step, q: QuestionDef, pair: HeadToHead | null): Why | null {
  if (s.reason === 'mood') return { kind: 'mood', names: [] }
  if (s.reason === 'opening') return s.answered === 0 ? { kind: 'opening', names: [] } : null
  if (pair) return { kind: 'split', names: [pair.a.name, pair.b.name] }
  const touched = new Set(q.options.flatMap((o) => o.evidence.map((e) => e.trait as string)))
  const about = leadsOf(s.patterns).find((l) => {
    const p = def(l.id)
    return [...p.must, ...(p.mustAny ?? []), ...p.backedBy].some((c) => touched.has(c.trait))
  })
  if (!about) return null
  const reading = s.patterns.find((r) => r.id === about.id)!
  return { kind: s.reason === 'confirm' || reading.state === 'likely' ? 'confirm' : 'more', names: [about.name] }
}

/** The next "Settle it" question for a pattern, while it's still open and there are any left. */
function settleNext(a: ConsultAnswers, r: PatternRound): QuestionDef | null {
  if (!r.settling || r.settling.asked >= SETTLE_IN) return null
  const input = engineInput(a)
  const reading = step(input).patterns.find((x) => x.id === r.settling!.id)
  if (!reading || reading.state === 'likely' || reading.state === 'ruled-out') return null
  return settleQuestions(input, r.settling.id, 1)[0] ?? null
}

export function roundView(a: ConsultAnswers): RoundView {
  const r = round(a)
  const input = engineInput(a)
  const s = step(input)

  if (r.helps) return helpsView(verdict(input))

  const settling = settleNext(a, r)
  if (settling) {
    const pair = pairFor(settling, s.patterns)
    return {
      kind: 'question',
      question: settling,
      why: { kind: 'settle', names: [def(r.settling!.id).name] },
      headToHead: pair,
      leads: leadsOf(s.patterns),
      areas: areasOf(s, r.answers),
      progress: s.progress,
      asked: s.answered,
      canStop: false,
      settling: { name: def(r.settling!.id).name, asked: r.settling!.asked, of: SETTLE_IN },
    }
  }

  if (!r.stopped && !r.settling && s.next) {
    const leads = leadsOf(s.patterns)
    // The turn: once, after the gentle opening and the mood check, when something stands out.
    if (!r.turned && s.answered > LIMITS.gentleFirst && leads.length) {
      return { kind: 'turn', leads, lookalikes: hasLookalikes(leads), steady: areasOf(s, r.answers).filter((c) => c.state === 'steady').map((c) => c.label), progress: s.progress }
    }
    const pair = s.reason === 'split' || s.reason === 'confirm' || s.reason === 'narrow' ? pairFor(s.next, s.patterns) : null
    return {
      kind: 'question',
      question: s.next,
      why: whyOf(s, s.next, pair),
      headToHead: pair,
      // Names and dots only from the turn on: before it, Amp is still getting the big picture.
      leads: r.turned ? leads : [],
      areas: areasOf(s, r.answers),
      progress: s.progress,
      asked: s.answered,
      canStop: s.canShowResults,
      settling: null,
    }
  }

  return { kind: 'reveal', verdict: verdict(input), feedback: r.feedback, canKeepGoing: r.stopped && !!s.next && !r.settling, asked: s.answered }
}

function hasLookalikes(leads: Lead[]): boolean {
  const ids = new Set(leads.map((l) => l.id as string))
  return COMPLAINTS.some((c) => c.pairs.some((p) => ids.has(p.a) && ids.has(p.b)))
}

function helpsView(v: Verdict): RoundView {
  const signposts = v.signposts.map((id) => SIGNPOSTS.find((x) => x.id === id)!).filter(Boolean).map((x) => ({ id: x.id, text: x.text }))
  const habitIds = [...new Set(v.findings.filter((f) => f.kind !== 'signpost').flatMap((f) => f.habits))]
  const habits = habitIds.map((id) => HABITS.find((h) => h.id === id && h.status === 'live')).filter((h): h is (typeof HABITS)[number] => !!h).slice(0, 4).map((h) => ({ id: h.id, text: h.text }))
  const tests = v.unsure
    .map((u) => ({ a: def(u.a).name, b: def(u.b).name, habit: HABITS.find((h) => h.id === u.test && h.status === 'live')?.text ?? '' }))
    .filter((t) => t.habit)
  return { kind: 'helps', verdict: v, signposts, habits, tests }
}

/* ── What a tap does ────────────────────────────────────────────────────── */

/** An answer to the question on screen. */
export function answerRound(a: ConsultAnswers, questionId: string, optionId: string): PatternRound {
  const r = round(a)
  const answers = [...r.answers, { q: questionId, o: optionId }]
  if (!r.settling) return { ...r, answers }
  const settling = { ...r.settling, asked: r.settling.asked + 1 }
  const next: PatternRound = { ...r, answers, settling }
  // Settled, or the three are in: back to the results.
  return settleNext({ ...a, patterns: next }, next) ? next : { ...next, settling: null, stopped: true }
}

export const stopRound = (a: ConsultAnswers): PatternRound => ({ ...round(a), stopped: true })
export const keepGoing = (a: ConsultAnswers): PatternRound => ({ ...round(a), stopped: false })
export const seeTurn = (a: ConsultAnswers): PatternRound => ({ ...round(a), turned: true })
export const settle = (a: ConsultAnswers, id: PatternId): PatternRound => ({ ...round(a), settling: { id, asked: 0 } })
export const toHelps = (a: ConsultAnswers): PatternRound => ({ ...round(a), helps: true })
export const finishRound = (a: ConsultAnswers): PatternRound => ({ ...round(a), done: true })
export function sayOf(a: ConsultAnswers, id: PatternId, said: 'right' | 'not-quite'): PatternRound {
  const r = round(a)
  return { ...r, feedback: { ...r.feedback, [id]: r.feedback[id] === said ? undefined : said } }
}

/**
 * One step back inside the round, or null to leave it (back to the screen
 * before). From "What helps" to the results; from results cut short, back to
 * the questions; otherwise the last answer comes off.
 */
export function backInRound(a: ConsultAnswers): PatternRound | null {
  const r = round(a)
  if (r.done) return { ...r, done: false }
  if (r.helps) return { ...r, helps: false }
  if (r.settling) {
    if (r.settling.asked === 0) return { ...r, settling: null, stopped: true }
    return { ...r, answers: r.answers.slice(0, -1), settling: { ...r.settling, asked: r.settling.asked - 1 } }
  }
  if (r.stopped) return { ...r, stopped: false }
  if (!r.answers.length) return null
  const answers = r.answers.slice(0, -1)
  // Back past the turn's moment: it shows again on the way forward.
  const turned = r.turned && answers.length > LIMITS.gentleFirst
  return { ...r, answers, turned }
}

/** How far along the round is, 0–1, for the consult's meter: full once finished. */
export function roundProgress(a: ConsultAnswers): number {
  if (!a.patterns) return 0
  if (a.patterns.done || a.patterns.helps) return 1
  return progressOf(engineInput(a))
}

/** Numbers as words, for a heading. */
const COUNT = ['No', 'One', 'Two', 'Three', 'Four']

/**
 * Every fixed line the round shows, in one place: the screens read it, and so
 * does the review pack, so what's signed off is what's on screen. `{n}`,
 * `{a}`, `{b}` and `{habit}` are filled in where they're shown.
 */
export const ROUND_COPY = {
  turn: {
    one: 'One thing stands out',
    many: '{n} things stand out',
    lookalikes: 'They look alike from the outside, but they need different things. A few questions will tell them apart.',
    whetherOne: 'A few more questions will show whether it really fits.',
    whichOfThese: 'A few more questions will show which of these really fits.',
    steady: '{a} look steady.',
    button: 'Work it out',
  },
  reveal: {
    pulled: 'Your answers pulled different ways',
    pulledHint: 'So I’ve held back from calling anything. Here’s what might be worth a closer look.',
    found: 'Here’s what stands out',
    foundHint: 'From your {n} answers.',
    possible: 'Nothing I can call yet',
    possibleHint: 'A couple of things might be worth settling.',
    nothing: 'Nothing big stands out',
    nothingHint: 'From your {n} answers, things look steady.',
    likely: 'Most likely',
    measured: 'From your answers',
    gp: 'Worth a word with your GP',
    reassurance: 'Nothing to fix',
    because: 'Because',
    notBecause: 'Not {a}, because',
    notQuite: 'Noted. I’ll leave it out of your stack.',
    closerLook: 'Worth a closer look',
    settle: 'Settle it in {n}',
    cantTell: 'Can’t tell yet',
    cantTellLine: '{a} or {b}: a two-week test on the next screen will tell.',
    alsoChecked: 'Also checked',
    setAside: '{a}: set aside.',
    keepGoing: 'Keep going: a few more questions',
  },
  helps: {
    heading: 'What helps',
    hintSignposts: 'Professional help first, then the small changes.',
    hint: 'Small changes first. Your stack comes next.',
    signpost: 'Before anything else',
    habits: 'Small changes that help',
    testTitle: 'A two-week test',
    test: 'Not sure yet whether it’s {a} or {b}. Try this for two weeks: {habit} If things lift, it’s the first.',
    next: 'Next: what you already take, a quick safety check, then your stack.',
  },
  why: {
    label: 'Why I’m asking: ',
    opening: 'Some of these won’t seem related. That’s on purpose.',
    mood: 'I ask everyone this one, so I can point you to the right help if it’s ever needed.',
    split: 'This helps tell {a} and {b} apart.',
    confirm: 'Checking {a} from another angle.',
    settle: 'One of up to three questions to settle {a}.',
    more: 'This tells me more about {a}.',
  },
} as const

/** A line from `ROUND_COPY` with its gaps filled. */
export function fillCopy(line: string, values: Partial<Record<'n' | 'a' | 'b' | 'habit', string | number>>): string {
  return line.replace(/\{(n|a|b|habit)\}/g, (_m, k: 'n' | 'a' | 'b' | 'habit') => String(values[k] ?? ''))
}

/** The frame's heading and the line under it, for each screen of the round. */
export function roundHeading(v: RoundView): { heading: string; hint?: string } {
  const c = ROUND_COPY
  switch (v.kind) {
    case 'question':
      return { heading: v.question.text, hint: v.question.hint }
    case 'turn':
      return {
        heading: v.leads.length === 1 ? c.turn.one : fillCopy(c.turn.many, { n: COUNT[v.leads.length] }),
        hint: v.lookalikes ? c.turn.lookalikes : v.leads.length === 1 ? c.turn.whetherOne : c.turn.whichOfThese,
      }
    case 'reveal': {
      const found = v.verdict.findings.filter((f) => f.kind !== 'reassurance')
      if (!v.verdict.hungTogether) return { heading: c.reveal.pulled, hint: c.reveal.pulledHint }
      if (found.length) return { heading: c.reveal.found, hint: fillCopy(c.reveal.foundHint, { n: v.asked }) }
      if (v.verdict.possible.length) return { heading: c.reveal.possible, hint: c.reveal.possibleHint }
      return { heading: c.reveal.nothing, hint: fillCopy(c.reveal.nothingHint, { n: v.asked }) }
    }
    case 'helps':
      return { heading: c.helps.heading, hint: v.signposts.length ? c.helps.hintSignposts : c.helps.hint }
  }
}

/** The round is finished: the person has been through "What helps". */
export const roundFinished = (a: ConsultAnswers): boolean => !!a.patterns?.done

/** Findings the person didn't say "Not quite" to: what shapes the stack. */
export function keptFindings(a: ConsultAnswers, v: Verdict): Verdict['findings'] {
  const said = a.patterns?.feedback ?? {}
  return v.findings.filter((f) => said[f.id] !== 'not-quite')
}

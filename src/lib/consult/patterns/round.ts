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
 *   reveal     the closest match, always, and how sure Amp is; what they said
 *              that points to it; the first thing to try; and what else is
 *              possible. Professional help comes before any of it.
 *
 * The same leads, in the same order, are on the reveal, the review and the
 * results page, and shape the box (`matchesOf`).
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
import { reasonsFor, verdict, type Verdict } from './verdict'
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
  /** Finished: on to the rest of the consult. */
  done: boolean
  /** Close calls go the same way after a reload: the consult's id. */
  seed: string
}

export const newRound = (seed: string): PatternRound => ({ answers: [], stopped: false, turned: false, settling: null, feedback: {}, done: false, seed })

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
  | {
      kind: 'reveal'
      verdict: Verdict
      /** Closest first, three at most. Empty only when they've said "Not me" to every one. */
      matches: Match[]
      /** Ones they said "Not me" to, so it can be undone. */
      dismissed: { id: PatternId; name: string }[]
      signposts: { id: string; text: string }[]
      canKeepGoing: boolean
      asked: number
    }

/** How sure Amp is of a match: 3 pretty sure, 2 fairly sure, 1 a first guess. */
export type Sure = 1 | 2 | 3

/** Something the answers point to, as the reveal shows it. */
export interface Match {
  id: PatternId
  name: string
  line: string
  kind: PatternDef['kind']
  sure: Sure
  /** What they said that points to it. */
  told: string[]
  /** The first thing to try: an approved habit, when it has one. */
  tryFirst: string | null
  /** How many questions would settle it, within the most anyone is asked. */
  settleIn: number
}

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

/** Nearly there on its own, but not over the bar for "possible": a first guess, never a signpost to a GP. */
function nearest(patterns: PatternReading[]): PatternReading[] {
  const open = patterns.filter((r) => def(r.id).kind !== 'signpost' && r.state !== 'ruled-out').sort((x, y) => y.chance - x.chance)
  return [open.find((r) => r.clues.length > 0) ?? open[0]].filter(Boolean)
}

/**
 * What the answers point to, closest first, three at most: the turn's leads,
 * without any they said "Not me" to. With no lead, the nearest there is, so
 * nobody ends with nothing.
 */
export function matchedReadings(a: ConsultAnswers, patterns: PatternReading[]): PatternReading[] {
  const said = round(a).feedback
  const open = patterns.filter((r) => said[r.id] !== 'not-quite')
  const ids = leadsOf(open).map((l) => l.id)
  return ids.length ? ids.map((id) => open.find((r) => r.id === id)!) : nearest(open)
}

/** Told apart by the answers, and by whether they hung together at all. */
function sureOf(r: PatternReading, hungTogether: boolean): Sure {
  if (!hungTogether) return 1
  return r.state === 'likely' ? 3 : r.chance >= 0.5 ? 2 : 1
}

export function matchesOf(a: ConsultAnswers, v: Verdict = verdict(engineInput(a))): Match[] {
  const input = engineInput(a)
  const room = Math.max(0, LIMITS.maxAnswers - v.step.answered)
  return matchedReadings(a, v.step.patterns).map((r) => {
    const p = def(r.id)
    const habit = p.habits.map((id) => HABITS.find((h) => h.id === id && h.status === 'live')).find(Boolean)
    return {
      id: r.id,
      name: p.name,
      line: p.line,
      kind: p.kind,
      sure: sureOf(r, v.hungTogether),
      told: reasonsFor(r).slice(0, 3),
      tryFirst: habit?.text ?? null,
      settleIn: r.state === 'likely' ? 0 : settleQuestions(input, r.id, Math.min(SETTLE_IN, room)).length,
    }
  })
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

  const v = verdict(input)
  return {
    kind: 'reveal',
    verdict: v,
    matches: matchesOf(a, v),
    dismissed: (Object.keys(r.feedback) as PatternId[]).filter((id) => r.feedback[id] === 'not-quite').map((id) => ({ id, name: def(id).name })),
    signposts: v.signposts.map((id) => SIGNPOSTS.find((x) => x.id === id)!).filter(Boolean).map((x) => ({ id: x.id, text: x.text })),
    canKeepGoing: r.stopped && !!s.next && !r.settling,
    asked: s.answered,
  }
}

function hasLookalikes(leads: Lead[]): boolean {
  const ids = new Set(leads.map((l) => l.id as string))
  return COMPLAINTS.some((c) => c.pairs.some((p) => ids.has(p.a) && ids.has(p.b)))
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
export const finishRound = (a: ConsultAnswers): PatternRound => ({ ...round(a), done: true })
export function sayOf(a: ConsultAnswers, id: PatternId, said: 'right' | 'not-quite'): PatternRound {
  const r = round(a)
  return { ...r, feedback: { ...r.feedback, [id]: r.feedback[id] === said ? undefined : said } }
}

/**
 * One step back inside the round, or null to leave it (back to the screen
 * before). From results cut short, back to the questions; otherwise the last answer comes off.
 */
export function backInRound(a: ConsultAnswers): PatternRound | null {
  const r = round(a)
  if (r.done) return { ...r, done: false }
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
  if (a.patterns.done) return 1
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
    one: 'One thing stands out so far',
    many: '{n} things stand out so far',
    lookalikes: 'They look alike from the outside, but they need different things. A few questions will tell them apart.',
    whetherOne: 'A few more questions will show whether it really fits.',
    whichOfThese: 'A few more questions will show which of these really fits.',
    steady: '{a} look steady.',
    button: 'Work it out',
  },
  reveal: {
    mostLikeYou: 'Most like you',
    sure3: 'Pretty sure',
    sure2: 'Fairly sure',
    sure1: 'A first guess',
    /** Under a first guess whose answers went different ways. */
    pulled: 'Your answers pointed a few different ways, so take this lightly.',
    /** Under a first guess with nothing stronger behind it. */
    nothingStrong: 'Nothing strong stands out. This is the nearest fit.',
    gp: 'Worth a word with your GP',
    signpost: 'Before anything else',
    told: 'You told us',
    tryFirst: 'Try this first',
    also: 'Also possible',
    settle: 'Settle it in {n}',
    notMe: 'Not me',
    notMeDone: '{a} is out of your box.',
    putBack: 'Put it back',
    allOut: 'None of those, then',
    allOutHint: 'Your box will follow your goals instead.',
    keepGoing: 'Keep going: a few more questions',
    next: 'Next: what you already take, a quick safety check, then your box.',
    button: 'Carry on',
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
export function roundHeading(v: RoundView): { heading: string; hint?: string; kicker?: string } {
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
      const top = v.matches[0]
      return top ? { heading: top.name, hint: top.line, kicker: top.kind === 'signpost' ? c.reveal.gp : c.reveal.mostLikeYou } : { heading: c.reveal.allOut, hint: c.reveal.allOutHint }
    }
  }
}

/** The round is finished: the person has carried on from the reveal. */
export const roundFinished = (a: ConsultAnswers): boolean => !!a.patterns?.done

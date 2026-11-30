/**
 * What has to stay true of the pattern library, however it grows. Each check
 * is a rule from the approved proposal, so a pattern added later can't quietly
 * break the promise that no single answer makes a finding, or that lookalikes
 * can always be told apart.
 *
 * Returns the problems in plain words; an empty list means the library holds.
 */

import { HABITS, SIGNPOSTS, SOURCES } from './sources'
import { QUESTIONS, TRAINS_GATE, type QuestionDef } from './questions'
import { TRAITS, TRAIT_BY_ID } from './traits'
import { PATTERNS, PATTERN_BY_ID } from './patterns'
import { COMPLAINTS } from './complaints'
import type { Cue, PatternDef, TraitDef } from './types'

/** Words that would turn a description into a claim or a diagnosis. */
const CLAIMY = /\b(deficien\w*|disorder|syndrome|anxiety|anxious|depress\w*|insomnia|immun\w*|cure[sd]?|treat\w*|prevent\w*|boost\w*|diagnos\w*|disease)\b/i

type P = PatternDef

/** The traits a pattern reads as evidence for it. */
export function signature(p: P): Cue[] {
  return [...p.must, ...(p.mustAny ?? []), ...p.backedBy]
}

const same = (a: Cue, b: Cue) => a.trait === b.trait && a.high === b.high
const has = (list: Cue[], c: Cue) => list.some((x) => same(x, c))
const mentions = (p: P, trait: string) => [...signature(p), ...p.ruledOutBy].some((c) => c.trait === trait)

export function checkLibrary(): string[] {
  const problems: string[] = []
  const habitIds = new Set(HABITS.map((h) => h.id))
  const signpostIds = new Set(SIGNPOSTS.map((s) => s.id))
  const sourceIds = new Set(SOURCES.map((s) => s.id))

  // What shapes the stack says why, in the member's terms.
  for (const p of PATTERNS as PatternDef[]) {
    if (p.kind === 'cause' && Object.keys(p.needs).length && !p.because) problems.push(`"${p.name}" shapes the stack but has no reason line ("For your…").`)
    if (p.because && (CLAIMY.test(p.because) || !/^For /.test(p.because))) problems.push(`"${p.name}"'s reason line should start "For" and make no claim: "${p.because}".`)
    if (p.keepOut?.length && !p.keepOutWhy) problems.push(`"${p.name}" keeps something out without saying why.`)
  }

  // Ids are unique.
  for (const [what, ids] of [['trait', TRAITS.map((t) => t.id)], ['pattern', PATTERNS.map((p) => p.id)], ['habit', HABITS.map((h) => h.id)]] as const) {
    const seen = new Set<string>()
    for (const id of ids) {
      if (seen.has(id)) problems.push(`Two ${what}s are called "${id}".`)
      seen.add(id)
    }
  }

  for (const p of PATTERNS as P[]) {
    const sig = signature(p)
    const where = `"${p.name}"`
    for (const c of [...sig, ...p.ruledOutBy]) if (!(c.trait in TRAIT_BY_ID)) problems.push(`${where} uses a trait that doesn't exist: ${c.trait}.`)

    // No single answer makes a finding: something it must have, and at least three traits of evidence.
    if (p.must.length === 0 && !(p.mustAny ?? []).length) problems.push(`${where} has nothing it must have.`)
    if (sig.length < 3) problems.push(`${where} rests on ${sig.length} traits; it needs at least 3.`)
    // Clues from more than one part of life, for anything Amp acts on.
    const areas = new Set(sig.map((c) => TRAIT_BY_ID[c.trait as keyof typeof TRAIT_BY_ID]?.area))
    if (p.kind === 'cause' && areas.size < 2) problems.push(`${where} only looks at one area of life.`)
    // A trait can't count both for and against it.
    for (const c of p.ruledOutBy) if (has(sig, c)) problems.push(`${where} both needs and is ruled out by ${c.trait} (${c.high ? 'high' : 'low'}).`)

    // What each kind of pattern may do.
    const needs = Object.values(p.needs).filter((n) => (n ?? 0) > 0).length
    if (p.kind === 'cause' && !p.habits.length) problems.push(`${where} is a cause with no habit to try first.`)
    if (p.kind === 'cause' && !needs) problems.push(`${where} is a cause the stack does nothing about.`)
    if (p.kind !== 'cause' && needs) problems.push(`${where} is a ${p.kind}, so it must never add to the stack.`)
    if (p.kind === 'signpost' && !(p.signposts ?? []).length) problems.push(`${where} is a signpost that points nowhere.`)

    for (const h of p.habits) if (!habitIds.has(h)) problems.push(`${where} points to a habit that doesn't exist: ${h}.`)
    for (const s of p.signposts ?? []) if (!signpostIds.has(s)) problems.push(`${where} points to a signpost that doesn't exist: ${s}.`)
    if (!p.basis.length) problems.push(`${where} doesn't say what guidance it rests on.`)
    for (const b of p.basis) if (!sourceIds.has(b)) problems.push(`${where} cites a source that doesn't exist: ${b}.`)
    for (const f of p.feeds ?? []) {
      if (!(f in PATTERN_BY_ID)) problems.push(`${where} feeds a pattern that doesn't exist: ${f}.`)
      if (f === p.id) problems.push(`${where} feeds itself.`)
    }
    if (!p.complaints.length) problems.push(`${where} doesn't belong to any complaint.`)

    // Everyday words, never a claim or a diagnosis.
    for (const text of [p.name, p.line]) if (CLAIMY.test(text)) problems.push(`${where} says "${text.match(CLAIMY)![0]}".`)
  }

  // Two patterns with the same must-haves can never be told apart.
  const keys = new Map<string, string>()
  for (const p of PATTERNS as P[]) {
    const key = [...p.must, ...(p.mustAny ?? [])].map((c) => `${c.trait}:${c.high}`).sort().join('|')
    if (keys.has(key)) problems.push(`"${p.name}" and "${keys.get(key)}" have the same must-haves.`)
    keys.set(key, p.name)
  }

  // Lookalikes: every complaint in use is described, and every pair can be split.
  const complaintIds = new Set(COMPLAINTS.map((c) => c.id))
  for (const p of PATTERNS as P[]) for (const c of p.complaints) if (!complaintIds.has(c)) problems.push(`"${p.name}" belongs to a complaint with no lookalike group: ${c}.`)
  for (const complaint of COMPLAINTS) {
    const members = (PATTERNS as P[]).filter((p) => p.complaints.includes(complaint.id))
    if (members.length < 2) problems.push(`"${complaint.label}" has fewer than two possible causes, so there's nothing to tell apart.`)
    if (members.length >= 2 && !complaint.pairs.length) problems.push(`"${complaint.label}" has no lookalike pairs.`)
    if (CLAIMY.test(complaint.label)) problems.push(`"${complaint.label}" says "${complaint.label.match(CLAIMY)![0]}".`)
    for (const pair of complaint.pairs) {
      const a = PATTERN_BY_ID[pair.a as keyof typeof PATTERN_BY_ID] as P | undefined
      const b = PATTERN_BY_ID[pair.b as keyof typeof PATTERN_BY_ID] as P | undefined
      const name = `${pair.a} vs ${pair.b} (${complaint.label})`
      if (!a || !b) {
        problems.push(`${name}: one of the pair doesn't exist.`)
        continue
      }
      if (!a.complaints.includes(complaint.id) || !b.complaints.includes(complaint.id)) problems.push(`${name}: both have to belong to this complaint.`)
      if (pair.tells.length < 3) problems.push(`${name}: needs at least 3 tells, has ${pair.tells.length}.`)
      for (const side of [a, b]) if (!pair.tells.some((t) => t.points === side.id)) problems.push(`${name}: nothing points at ${side.id}.`)
      for (const t of pair.tells) {
        const toward = t.points === a.id ? a : t.points === b.id ? b : null
        const other = toward === a ? b : a
        if (!toward) {
          problems.push(`${name}: a tell points at ${t.points}, which isn't in the pair.`)
          continue
        }
        if (!(t.trait in TRAIT_BY_ID)) problems.push(`${name}: tell uses a trait that doesn't exist: ${t.trait}.`)
        if (!mentions(toward, t.trait) && !mentions(other, t.trait)) problems.push(`${name}: ${t.trait} isn't part of either pattern.`)
        // A tell can't be evidence for the other side as well.
        if (has(signature(other), t)) problems.push(`${name}: ${t.trait} (${t.high ? 'high' : 'low'}) also backs ${other.id}, so it can't tell them apart.`)
      }
    }
  }

  // Every trait earns its place.
  const used = new Set((PATTERNS as P[]).flatMap((p) => [...signature(p), ...p.ruledOutBy].map((c) => c.trait)))
  for (const t of TRAITS) if (!used.has(t.id)) problems.push(`The trait "${t.label}" isn't used by any pattern.`)
  for (const t of TRAITS as readonly TraitDef[]) if (t.source === 'measured' && !t.measuredFrom) problems.push(`The trait "${t.label}" is measured but doesn't say from what.`)

  // Customer-facing words, everywhere.
  for (const t of TRAITS) for (const text of [t.label, t.means]) if (CLAIMY.test(text)) problems.push(`Trait "${t.label}" says "${text.match(CLAIMY)![0]}".`)
  for (const h of HABITS) {
    if (CLAIMY.test(h.text)) problems.push(`Habit "${h.id}" says "${h.text.match(CLAIMY)![0]}".`)
    if (!sourceIds.has(h.source)) problems.push(`Habit "${h.id}" cites a source that doesn't exist: ${h.source}.`)
  }
  for (const s of SIGNPOSTS) {
    if (CLAIMY.test(s.text)) problems.push(`Signpost "${s.id}" says "${s.text.match(CLAIMY)![0]}".`)
    if (!sourceIds.has(s.source)) problems.push(`Signpost "${s.id}" cites a source that doesn't exist: ${s.source}.`)
  }

  return problems
}

/* ── The question bank (phase 2) ─────────────────────────────────────────── */


/** Phrases that make a question sound like an app trying too hard. */
const TRYHARD = /\b(let['’]s|picture this|imagine|journey|unlock|superpower|vibes?|game[- ]?changer|dive in|level up|crush(ing)?|hacks?|amazing|awesome|super)\b/i
const EMOJI = /\p{Extended_Pictographic}/u

/** Which way each trait can be moved by some answer in the bank. */
export function reach(): Map<string, { up: number; down: number; questions: Set<string> }> {
  const m = new Map<string, { up: number; down: number; questions: Set<string> }>()
  for (const q of QUESTIONS) for (const o of q.options) for (const e of o.evidence) {
    const r = m.get(e.trait) ?? { up: 0, down: 0, questions: new Set<string>() }
    if (e.high) r.up++
    else r.down++
    r.questions.add(q.id)
    m.set(e.trait, r)
  }
  return m
}

export function checkQuestions(): string[] {
  const problems: string[] = []
  const seen = new Set<string>()
  for (const q of QUESTIONS as QuestionDef[]) {
    const where = `Question "${q.id}"`
    if (seen.has(q.id)) problems.push(`Two questions are called "${q.id}".`)
    seen.add(q.id)

    // Clean, plain and current: no shouting, no gimmicks, no claims.
    if (q.format === 'choice' && !/[?…]$/.test(q.text)) problems.push(`${where} should end with a question mark or an ellipsis.`)
    if (q.format === 'statement' && !/\.$/.test(q.text)) problems.push(`${where} is a statement and should end with a full stop.`)
    if (q.text.length > 120) problems.push(`${where} is ${q.text.length} characters; keep it under 120.`)
    for (const text of [q.text, ...q.options.map((o) => o.label)]) {
      if (/!/.test(text)) problems.push(`${where} uses an exclamation mark: "${text}".`)
      if (/[—–]/.test(text)) problems.push(`${where} uses a dash: "${text}".`)
      if (EMOJI.test(text)) problems.push(`${where} uses an emoji: "${text}".`)
      if (TRYHARD.test(text)) problems.push(`${where} says "${text.match(TRYHARD)![0]}".`)
      if (CLAIMY.test(text)) problems.push(`${where} says "${text.match(CLAIMY)![0]}".`)
    }
    for (const o of q.options) if (o.label.length > 48) problems.push(`${where}: the option "${o.label}" is too long.`)

    // Options that make sense as a set.
    const labels = q.options.map((o) => o.label)
    if (new Set(labels).size !== labels.length) problems.push(`${where} repeats an option.`)
    if (q.format === 'statement' && labels.join('|') !== 'Me|Sometimes|Not me') problems.push(`${where} should be answered Me, Sometimes or Not me.`)
    if (q.format === 'choice' && (q.options.length < 2 || q.options.length > 7)) problems.push(`${where} has ${q.options.length} options; 2 to 7.`)
    if (q.options.filter((o) => o.evidence.length).length < 2) problems.push(`${where} barely moves anything: fewer than two answers carry evidence.`)
    if (q.sensitive && q.format === 'choice' && !labels.some((l) => /rather not say/i.test(l))) problems.push(`${where} is sensitive and needs an "I’d rather not say".`)
    if (q.area === 'training' && q.askIf !== 'trains' && q.id !== TRAINS_GATE) problems.push(`${where} is about training, so it's only for people who train.`)
    for (const o of q.options) for (const e of o.evidence) if (!(e.trait in TRAIT_BY_ID)) problems.push(`${where} moves a trait that doesn't exist: ${e.trait}.`)
  }

  // Every asked trait builds from several answers, and can be moved both ways.
  const r = reach()
  for (const t of TRAITS as readonly TraitDef[]) {
    const got = r.get(t.id)
    if (t.source === 'asked') {
      if (!got || got.questions.size < 2) problems.push(`The trait "${t.label}" is asked but only ${got?.questions.size ?? 0} question(s) build it; it needs 2 or more.`)
      else if (!got.up || !got.down) problems.push(`The trait "${t.label}" can only be pushed one way; some answer should point each way.`)
    }
  }

  // Every lookalike tell can actually be asked about.
  for (const complaint of COMPLAINTS) for (const pair of complaint.pairs) for (const t of pair.tells) {
    const trait = TRAIT_BY_ID[t.trait as keyof typeof TRAIT_BY_ID] as TraitDef | undefined
    if (!trait || trait.source === 'measured') continue
    const got = r.get(t.trait)
    if (!got || !(t.high ? got.up : got.down)) problems.push(`The tell "${trait.label}: ${t.high ? 'yes' : 'no'}" (${pair.a} vs ${pair.b}) has no question that can show it.`)
  }

  // Every pattern's must-haves can be reached.
  for (const p of PATTERNS as PatternDef[]) for (const c of [...p.must, ...(p.mustAny ?? [])]) {
    const trait = TRAIT_BY_ID[c.trait as keyof typeof TRAIT_BY_ID] as TraitDef | undefined
    if (trait && trait.source === 'asked' && !r.has(c.trait)) problems.push(`"${p.name}" needs "${trait.label}", which no question asks about.`)
  }

  // A real mix of direct, indirect and flipped.
  for (const kind of ['direct', 'indirect', 'flipped'] as const) {
    const share = QUESTIONS.filter((q) => q.kind === kind).length / QUESTIONS.length
    if (share < 0.15) problems.push(`Only ${Math.round(share * 100)}% of questions are ${kind}; aim for at least 15%.`)
  }

  return problems
}

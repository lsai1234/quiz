/**
 * "Not liking this? Tell [Name]": the only way a member asks the trainer
 * anything now. Feedback on one exercise or on the whole plan becomes a
 * suggested change for the founders, who approve it, amend it, or keep the
 * plan as it is. Nothing reaches the member's plan until a person says yes;
 * then it shows as "Updated by [Name]".
 *
 * Pure: the reasons, the rules' suggestion, the change in words, and applying
 * it. The AI's part (reading a comment with no reason ticked, or picking which
 * alternative fits it) is in `feedback-draft.ts`, and only ever narrows what
 * the rules already allow.
 */
import { alternativesFor } from '@/lib/training/generate'
import { changePrefs, trainerEdit, type TrainerEdit } from '@/lib/training/edit'
import { exerciseById } from '@/lib/training/library'
import { MINUTES, WEEKDAYS, type Minutes, type StrengthSession, type TrainerChange, type TrainingPlan, type Weekday } from '@/lib/training/types'
import { FEEDBACK_COPY as F } from './feedback-copy'

export type FeedbackReason = 'too-hard' | 'too-easy' | 'no-kit' | 'dislike' | 'hurts' | 'too-long' | 'too-many-days' | 'other'

/** What they can say about one exercise, in the order shown. */
export const EXERCISE_REASONS: FeedbackReason[] = ['too-hard', 'too-easy', 'no-kit', 'dislike', 'hurts', 'other']
/** What they can say about the whole plan. */
export const PLAN_REASONS: FeedbackReason[] = ['too-hard', 'too-easy', 'too-long', 'too-many-days', 'other']

export type FeedbackTarget = { kind: 'exercise'; sessionId: string; exerciseId: string } | { kind: 'plan' }

export interface PlanFeedback {
  target: FeedbackTarget
  reasons: FeedbackReason[]
  /** What they typed, if anything (the message's text falls back to the reasons in words). */
  comment: string | null
  /** With the trainer, changed (approved or amended), or kept as it was. */
  state: 'waiting' | 'changed' | 'kept'
}

/** A change to a plan, as the founders see it and approve it. */
export interface PlanChangeDraft {
  /** One exercise at a time: a swap, or different sets and reps. */
  edits: TrainerEdit[]
  /** A setup change for the whole plan: shorter sessions, or fewer days. */
  prefs: { minutes?: Minutes; days?: Weekday[] } | null
}

export interface FeedbackSuggestion extends PlanChangeDraft {
  messageId: string
  /** The change in words, one line each, for the founders. */
  lines: string[]
  /** The note the member gets with it, ready to edit. */
  note: string
  /** The rules alone, or the rules with the AI's reading of their comment. */
  source: 'rules' | 'ai'
  /** They said it hurts: the note points to a GP or physio. */
  pain: boolean
  at: string
}

const MAX_SETS = 5
const MIN_SETS = 2

/* ── Reading what they sent ───────────────────────────────────────────────── */

/** Their reasons, kept only when they fit the target, once each, in the shown order. */
export function cleanReasons(raw: unknown, target: FeedbackTarget): FeedbackReason[] {
  const allowed = target.kind === 'exercise' ? EXERCISE_REASONS : PLAN_REASONS
  const given = Array.isArray(raw) ? raw : []
  return allowed.filter((r) => given.includes(r))
}

/** The target, when it's one in their plan as it is now. */
export function cleanTarget(raw: unknown, plan: TrainingPlan | null): FeedbackTarget | null {
  if (!raw || typeof raw !== 'object' || !plan) return null
  const r = raw as Record<string, unknown>
  if (r.kind === 'plan') return { kind: 'plan' }
  if (r.kind !== 'exercise' || typeof r.sessionId !== 'string' || typeof r.exerciseId !== 'string') return null
  const s = strengthSession(plan, r.sessionId)
  return s && s.exercises.some((p) => p.id === r.exerciseId) ? { kind: 'exercise', sessionId: s.id, exerciseId: r.exerciseId } : null
}

const strengthSession = (plan: TrainingPlan, id: string): StrengthSession | undefined =>
  plan.sessions.find((x): x is StrengthSession => x.id === id && x.type === 'strength')

const exName = (id: string) => exerciseById(id)?.name ?? 'that exercise'

/** What the feedback is about, in words: the exercise's name, or "Your plan". */
export function aboutOf(target: FeedbackTarget): string {
  return target.kind === 'exercise' ? exName(target.exerciseId) : F.yourPlan
}

/* ── The rules' suggestion ────────────────────────────────────────────────── */

/** Alternatives that suit their setup, for a swap: the first is the rules' pick. */
export function swapOptions(plan: TrainingPlan, sessionId: string, exerciseId: string): { id: string; name: string }[] {
  const s = strengthSession(plan, sessionId)
  if (!s) return []
  const others = s.exercises.filter((p) => p.id !== exerciseId).map((p) => p.id)
  return alternativesFor(exerciseId, plan.prefs, others).map((e) => ({ id: e.id, name: e.name }))
}

/**
 * The rules' change for what they said, or none (the founders read the
 * comment and decide). `pick` is an alternative the AI chose for a swap,
 * used only when it's one the rules allow.
 */
export function suggestChange(plan: TrainingPlan, feedback: Pick<PlanFeedback, 'target' | 'reasons'>, pick: string | null = null): PlanChangeDraft {
  const none: PlanChangeDraft = { edits: [], prefs: null }
  const has = (r: FeedbackReason) => feedback.reasons.includes(r)
  const t = feedback.target

  if (t.kind === 'exercise') {
    const s = strengthSession(plan, t.sessionId)
    const p = s?.exercises.find((x) => x.id === t.exerciseId)
    if (!s || !p) return none
    if (has('hurts') || has('no-kit') || has('dislike')) {
      const options = swapOptions(plan, s.id, p.id)
      const to = options.find((o) => o.id === pick) ?? options[0]
      return to ? { edits: [{ sessionId: s.id, exerciseId: p.id, swapTo: to.id }], prefs: null } : none
    }
    if (has('too-hard')) {
      if (p.sets > MIN_SETS) return { edits: [{ sessionId: s.id, exerciseId: p.id, sets: p.sets - 1 }], prefs: null }
      if (p.high > p.low) return { edits: [{ sessionId: s.id, exerciseId: p.id, high: Math.max(p.low, p.high - 2) }], prefs: null }
      return none
    }
    if (has('too-easy')) {
      if (p.sets < MAX_SETS) return { edits: [{ sessionId: s.id, exerciseId: p.id, sets: p.sets + 1 }], prefs: null }
      return { edits: [{ sessionId: s.id, exerciseId: p.id, low: p.low + 2, high: p.high + 2 }], prefs: null }
    }
    return none
  }

  // The whole plan. A setup change rebuilds what it touches, so it goes alone.
  const prefs: NonNullable<PlanChangeDraft['prefs']> = {}
  if (has('too-long')) {
    const shorter = [...MINUTES].reverse().find((m) => m < plan.prefs.minutes)
    if (shorter) prefs.minutes = shorter
  }
  if (has('too-many-days') && plan.prefs.days.length > 1) {
    prefs.days = [...plan.prefs.days].sort((a, b) => a - b).slice(0, -1)
  }
  if (Object.keys(prefs).length) return { edits: [], prefs }
  const edits: TrainerEdit[] = []
  for (const s of plan.sessions) {
    if (s.type !== 'strength') continue
    for (const p of s.exercises) {
      if (has('too-hard') && p.sets > MIN_SETS) edits.push({ sessionId: s.id, exerciseId: p.id, sets: p.sets - 1 })
      else if (has('too-easy') && !has('too-hard') && p.sets < MAX_SETS) edits.push({ sessionId: s.id, exerciseId: p.id, sets: p.sets + 1 })
    }
  }
  return { edits, prefs: null }
}

/* ── The change in words ──────────────────────────────────────────────────── */

const dayList = (days: readonly Weekday[]) => [...days].sort((a, b) => a - b).map((d) => F.dayShort[d]).join(', ')

/** One line per change, for the founders and for the member's "What's changed". */
export function describeChange(plan: TrainingPlan, change: PlanChangeDraft): string[] {
  const lines: string[] = []
  if (change.prefs?.minutes && change.prefs.minutes !== plan.prefs.minutes) lines.push(F.lineMinutes(plan.prefs.minutes, change.prefs.minutes))
  if (change.prefs?.days && change.prefs.days.join() !== plan.prefs.days.join()) lines.push(F.lineDays(dayList(plan.prefs.days), dayList(change.prefs.days)))
  for (const e of change.edits) {
    const p = strengthSession(plan, e.sessionId)?.exercises.find((x) => x.id === e.exerciseId)
    if (!p) continue
    if (e.swapTo && e.swapTo !== e.exerciseId) lines.push(F.lineSwap(exName(e.exerciseId), exName(e.swapTo)))
    if (typeof e.sets === 'number' && e.sets !== p.sets) lines.push(F.lineSets(exName(e.exerciseId), p.sets, e.sets))
    const low = e.low ?? p.low
    const high = e.high ?? p.high
    if (low !== p.low || high !== p.high) lines.push(F.lineReps(exName(e.exerciseId), `${p.low}–${p.high}`, `${low}–${high}`))
  }
  return lines
}

/** The note to the member that goes with the change, ready for the founders to edit. */
export function noteFor(feedback: Pick<PlanFeedback, 'target' | 'reasons'>, lines: readonly string[]): string {
  const pain = feedback.reasons.includes('hurts')
  if (!lines.length) return pain ? F.notePainOnly : F.noteNoChange
  return [F.noteChanged(lines), pain ? F.notePain : null].filter(Boolean).join(' ')
}

/* ── Applying it, once a person says yes ──────────────────────────────────── */

/** A change from the founders' screen, kept to what the rules allow. */
export function cleanChange(raw: unknown, plan: TrainingPlan): PlanChangeDraft | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null)
  const edits: TrainerEdit[] = (Array.isArray(r.edits) ? r.edits : [])
    .filter((e): e is Record<string, unknown> => Boolean(e) && typeof e === 'object')
    .filter((e) => typeof e.sessionId === 'string' && typeof e.exerciseId === 'string')
    .slice(0, 60)
    .map((e) => ({
      sessionId: e.sessionId as string,
      exerciseId: e.exerciseId as string,
      swapTo: typeof e.swapTo === 'string' && e.swapTo ? e.swapTo : null,
      sets: num(e.sets),
      low: num(e.low),
      high: num(e.high),
    }))
  const p = r.prefs && typeof r.prefs === 'object' ? (r.prefs as Record<string, unknown>) : null
  const minutes = MINUTES.find((m) => m === p?.minutes)
  const days = Array.isArray(p?.days) ? WEEKDAYS.filter((d) => (p!.days as unknown[]).includes(d)) : null
  const prefs = minutes || (days && days.length) ? { ...(minutes ? { minutes } : {}), ...(days && days.length ? { days } : {}) } : null
  if (!edits.length && !prefs) return null
  return { edits: prefs ? [] : edits, prefs }
}

/**
 * The plan with the change made under the trainer's name, or null when none
 * of it suits their setup any more (the plan moved on since).
 */
export function applyChange(plan: TrainingPlan, change: PlanChangeDraft, by: TrainerChange, now: Date): TrainingPlan | null {
  if (change.prefs) {
    const next = changePrefs(plan, change.prefs, now)
    return next === plan ? null : next
  }
  let next = plan
  let applied = 0
  for (const e of change.edits) {
    const edited = trainerEdit(next, e, by, now)
    if (edited) {
      next = edited
      applied++
    }
  }
  return applied ? next : null
}

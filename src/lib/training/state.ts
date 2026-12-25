/**
 * What `/api/hub/training` answers with, for the hub's screens. Types and the
 * one request shape only: safe to import in the browser.
 */
import type { TrainingAccess } from './access'
import type { PrefsDraft } from './prefs'
import type { ActivityKind, Felt, GoalKind, ReadinessRecord, RunSetup, Template, TrainingPlan, TrainingPrefs, Unit, WeekMode, Weekday } from './types'

import type { PublicTrainer } from '@/lib/trainer/types'

export interface TrainingState {
  access: TrainingAccess
  readiness: ReadinessRecord | null
  /** What comes before a first plan: the seven questions, or the line under their week only (Founders Hub → Training plan). */
  healthCheck?: 'questions' | 'statement'
  /** This week's plan, or null before the first one. */
  plan: TrainingPlan | null
  /** The first setup, filled in from their answers; only before the first plan. */
  draft: PrefsDraft | null
  /** The running part of a setup they'd started, as the form left it. */
  draftRun?: unknown
  /** The draft has something of theirs in it: their answers, or a setup they'd started. */
  draftKnown?: boolean
  /** Tutorial links by exercise or activity id. */
  tutorials: Record<string, string>
  /** Ask your trainer, while it's live: who checks the plan and answers questions. */
  trainer: PublicTrainer | null
  /** The trainer's tip on each exercise, by id (while the trainer is live). */
  tips?: Record<string, string>
  /** Uploaded videos by exercise or activity id, for the silent loop (Phase 2). */
  videos?: Record<string, string>
  /** Which coaching phases are on (Founders Hub → Training). */
  coaching?: { coaching: boolean; video: boolean; programmes: boolean }
  /** Their live calendar's address, once they've asked for one. */
  calendarUrl?: string | null
  /**
   * What they've told the trainer that's still being looked at ("Not liking
   * this?"): exercises as `sessionId:exerciseId`, and the plan as a whole.
   */
  feedback?: { exercises: string[]; plan: boolean }
}

export type TrainingAction =
  | { action: 'ready' }
  | { action: 'build'; prefs: TrainingPrefs; run?: RunSetup | null }
  | { action: 'prefs'; patch: Partial<Omit<TrainingPrefs, 'activities'>> }
  | { action: 'add-activity'; day: Weekday; kind: ActivityKind; minutes: number; name?: string }
  /** A training session more: one of the plan's shapes, or an empty one with a name of theirs. */
  | { action: 'add-session'; day: Weekday; template?: Template; name?: string }
  | { action: 'remove'; sessionId: string }
  /** `week`: this week only. `both`: share the day with the session there, rather than trade. */
  | { action: 'move'; sessionId: string; day: Weekday; scope?: 'always' | 'week'; both?: boolean }
  | { action: 'add-exercise'; sessionId: string; exerciseId: string }
  /** One of their own, kept to pick again; into a session (in place of `from`, for a swap) when it says which. */
  | { action: 'custom-exercise'; name: string; unit: Unit; sessionId?: string; from?: string }
  | { action: 'remove-exercise'; sessionId: string; exerciseId: string }
  | { action: 'reorder'; sessionId: string; order: string[] }
  | { action: 'dose'; sessionId: string; exerciseId: string; sets?: number; low?: number; high?: number; restSec?: number }
  /** A word or two on an exercise, for next time. Empty takes it off. */
  | { action: 'note'; exerciseId: string; text: string }
  | { action: 'swap'; sessionId: string; from: string; to: string }
  | { action: 'rebuild-day'; sessionId: string }
  | { action: 'rebuild-week' }
  /** `early`: finished part-way, so only the sets they did are ticked. */
  | { action: 'done'; sessionId: string; done: boolean; early?: boolean }
  | { action: 'sets'; sessionId: string; exerciseId: string; doneSets: number }
  | { action: 'log'; exerciseId: string; weightKg: number | null; reps: number | null }
  /** One set done, with what was lifted: ticks it and logs it together. */
  | { action: 'log-set'; sessionId: string; exerciseId: string; set: number; weightKg: number | null; reps: number | null }
  /** The first setup as far as they've got, so leaving part-way loses nothing. */
  | { action: 'draft'; prefs: PrefsDraft; run: unknown }
  | { action: 'reset' }
  | { action: 'felt'; exerciseId: string; felt: Felt }
  | { action: 'week-mode'; kind: WeekMode | null }
  | { action: 'lighter'; sessionId: string; on: boolean }
  | { action: 'calendar-link' }
  | { action: 'intro-seen' }
  | { action: 'reminders'; days: boolean; recap: boolean }
  | { action: 'programme'; weeks: 8 | 12 }
  | { action: 'programme-stop' }
  | { action: 'programme-close' }
  | { action: 'goal'; kind: GoalKind | null; exerciseId?: string; targetKg?: number }
  | { action: 'goal-tick'; id: string }
  | { action: 'missed'; sessionId: string; to: Weekday | null }
  /** Set or change the running goal; null takes it out. */
  | { action: 'run'; run: RunSetup | null }
  /** What a run really was: ticks it too. */
  | { action: 'run-done'; sessionId: string; km: number; sec: number | null }
  /** A run they did on their own: only the log. */
  | { action: 'log-run'; on: string; km: number; sec: number | null }

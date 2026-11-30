/**
 * Amp's pattern engine, phase 1: the shapes of the library.
 *
 * Three layers (proposal "Amp's pattern engine", approved 2026-11-29):
 *
 *   Questions  feed  Traits  which form  Patterns
 *
 * A trait is one thing Amp is really measuring (sleep debt, mental load,
 * whether a lie-in fixes it). A pattern is a named combination of traits that
 * tend to go together, with a signature: the traits it must have, the ones
 * that back it up and the ones that rule it out. Patterns that share a
 * complaint ("tired most of the time") are lookalikes, and the pairs that look
 * most alike have traits written specifically to tell them apart.
 *
 * This phase is the library and its checks. The questions (phase 2) and the
 * engine that scores them (phase 3) are built on these ids.
 *
 * Pure data and types: no React, no storage.
 */

import type { NeedId } from '../knowledge'
import type { Ingredient } from '../circuit'

/** The twelve areas of life the bank covers. */
export type AreaId =
  | 'energy-sleep'
  | 'mood-stress'
  | 'getting-ill'
  | 'food'
  | 'drinks'
  | 'training'
  | 'joints'
  | 'digestion'
  | 'skin'
  | 'focus'
  | 'daylight'
  | 'life-stage'

export interface Area {
  id: AreaId
  label: string
  /** What the area covers, in a few words. */
  covers: string
}

/** Where a trait's evidence comes from. */
export type TraitSource =
  /** Built up from questions in the bank. */
  | 'asked'
  /** Read straight from a core answer (sleep window, caffeine, protein, daylight, plate…). */
  | 'measured'

export interface TraitDef {
  id: string
  area: AreaId
  /** Plain words, as Amp would say it back. */
  label: string
  /** The same, when it's clearly not the case: "A lie-in doesn’t fix it". */
  no: string
  /** What it means when it's high, in one line. */
  means: string
  source: TraitSource
  /** For a measured trait: the core answer it's read from. */
  measuredFrom?: string
  /** A "what fixes it" trait: the strongest tell-apart evidence there is. */
  fixes?: boolean
  /** Asked gently, and only where it matters (mood, periods, menopause). */
  sensitive?: boolean
}

/** Things that fix, cause or point the way: a cue is a trait at its high or low end. */
export interface Cue<T extends string = string> {
  trait: T
  /** True: the trait is there (high). False: it's clearly not (low). */
  high: boolean
}

/** What people come in feeling. Patterns that share one are lookalikes. */
export type ComplaintId = 'tired' | 'mood' | 'aches' | 'ill' | 'focus' | 'cramps' | 'sleep' | 'digestion' | 'skin' | 'strength'

export type PatternKind =
  /** A cause Amp can act on: habits, and products by name. */
  | 'cause'
  /** Only a professional or a test can tell: signposted, never sold on. */
  | 'signpost'
  /** Nothing to fix: the honest answer, and the reason to trust the rest. */
  | 'reassurance'

export interface PatternDef<T extends string = string, P extends string = string> {
  id: P
  /** Everyday words, never a condition. */
  name: string
  /** One line a person would recognise. */
  line: string
  kind: PatternKind
  complaints: ComplaintId[]
  /** All of these, or it isn't this pattern. */
  must: Cue<T>[]
  /** At least one of these as well (an empty list means no extra requirement). */
  mustAny?: Cue<T>[]
  /** Each one present makes it likelier. */
  backedBy: Cue<T>[]
  /** Any one present makes it unlikely. */
  ruledOutBy: Cue<T>[]
  /** What helps, first. Ids from `habits.ts` (approved or proposed). */
  habits: string[]
  /** What the stack does about it, by the engine's needs. Never for a signpost. */
  needs: Partial<Record<NeedId, number>>
  /** Pointers to professional help, shown before anything is sold. */
  signposts?: string[]
  /** Kept out of the stack when this pattern is found. */
  keepOut?: Ingredient[]
  /** Said beside the keep-out, in the member's terms: "it’s likely part of what keeps you wired". */
  keepOutWhy?: string
  /**
   * The stack's reason line when this pattern shapes it: "For your short
   * nights". Every cause with needs has one. Only shown beside a product with
   * an approved claim for the need it meets.
   */
  because?: string
  /** Patterns this one tends to feed: the chains the reveal can draw. */
  feeds?: P[]
  /** The guidance it rests on: ids from `sources.ts`. */
  basis: string[]
}

/** A pair of lookalikes and the traits that tell them apart. */
export interface TellApart<T extends string = string, P extends string = string> {
  a: P
  b: P
  /** Each tell: this trait, at this end, points at `points`. */
  tells: (Cue<T> & { points: P })[]
}

export interface ComplaintDef<T extends string = string, P extends string = string> {
  id: ComplaintId
  /** As a person would say it. */
  label: string
  /** The pairs that look most alike, with what splits them. */
  pairs: TellApart<T, P>[]
}

export interface Source {
  id: string
  label: string
  url?: string
}

export interface Signpost {
  id: string
  /** When it shows, in plain words (for review). */
  when: string
  /** What Amp says. */
  text: string
  source: string
}

export interface HabitRef {
  id: string
  /** The change, in a line (for review; the live wording is in `habits.ts`). */
  text: string
  /** Already approved and live in the consult, or new and needing approval. */
  status: 'live' | 'proposed'
  source: string
}

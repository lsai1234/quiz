/**
 * The member hub, shown: the shop's banner and the page behind it
 * (`/shop/hub`). Everything a visitor plays with there is the hub's own: the
 * weeks come from the plan builder, the day is the Test views' sample member,
 * and the questions are ones to ask, never a made-up answer.
 *
 * `BANNER_WEEKS` is the builder's answer for one ordinary set of choices,
 * written down so the shop's front needn't carry the whole exercise library.
 * `showcase.test.ts` builds the same weeks and fails if the two part ways.
 *
 * Pure: no DOM.
 */
import type { Equipment, Focus, Template, TrainingPrefs, Weekday } from '@/lib/training/types'
import type { OfferSettings } from '@/lib/offer/settings'
import { trainerLive } from '@/lib/offer/settings'

export type HubView = 'plan' | 'day' | 'trainer'

/** The scenes there are, given what the founders have switched on. */
export function hubViews(settings: Pick<OfferSettings, 'services' | 'trainer'>): HubView[] {
  return [settings.services.training ? 'plan' : null, 'day', trainerLive(settings) ? 'trainer' : null].filter((v): v is HubView => v !== null)
}

/* ── The week ─────────────────────────────────────────────────────────── */

export const DAY_COUNTS = [2, 3, 4, 5] as const
export type DayCount = (typeof DAY_COUNTS)[number]

/** Which days, for each number of them. */
export const TRAINING_DAYS: Record<DayCount, Weekday[]> = {
  2: [0, 3],
  3: [0, 2, 4],
  4: [0, 1, 3, 4],
  5: [0, 1, 2, 4, 5],
}

export function showcasePrefs(days: DayCount, focus: Focus, equipment: Equipment): TrainingPrefs {
  return { days: TRAINING_DAYS[days], minutes: 45, focus, split: 'auto', equipment, experience: 'some', avoid: [], activities: [], trainAt: 18 * 60 }
}

/** A session's name in one word, for a column a thumb wide. */
export const TEMPLATE_WORD: Record<Template, string> = {
  'full-a': 'Full',
  'full-b': 'Full',
  'full-c': 'Full',
  upper: 'Upper',
  lower: 'Lower',
  push: 'Push',
  pull: 'Pull',
  legs: 'Legs',
  'chest-tris': 'Chest',
  'back-bis': 'Back',
  'shoulders-arms': 'Arms',
  conditioning: 'Circuit',
  mobility: 'Mobility',
}

export interface BannerSession {
  /** How many exercises: a block each in the column. */
  moves: number
  day: Weekday
  template: Template
  minutes: number
}

export const BANNER_SEED = 1

export const BANNER_WEEKS: Record<DayCount, BannerSession[]> = {
  2: [
    { day: 0, template: 'full-a', minutes: 45, moves: 4 },
    { day: 3, template: 'full-b', minutes: 45, moves: 4 },
  ],
  3: [
    { day: 0, template: 'full-a', minutes: 45, moves: 4 },
    { day: 2, template: 'full-b', minutes: 45, moves: 4 },
    { day: 4, template: 'full-c', minutes: 45, moves: 5 },
  ],
  4: [
    { day: 0, template: 'upper', minutes: 45, moves: 4 },
    { day: 1, template: 'lower', minutes: 45, moves: 5 },
    { day: 3, template: 'upper', minutes: 45, moves: 4 },
    { day: 4, template: 'lower', minutes: 45, moves: 5 },
  ],
  5: [
    { day: 0, template: 'upper', minutes: 45, moves: 4 },
    { day: 1, template: 'lower', minutes: 45, moves: 5 },
    { day: 2, template: 'push', minutes: 45, moves: 5 },
    { day: 4, template: 'pull', minutes: 45, moves: 5 },
    { day: 5, template: 'legs', minutes: 45, moves: 5 },
  ],
}

/* ── The day ──────────────────────────────────────────────────────────── */

export interface DayItem {
  /** Minutes past midnight. */
  at: number
  what: string
  note: string
  icon: 'sun' | 'dumbbell' | 'shaker' | 'moon'
  training?: boolean
}

const DAY: DayItem[] = [
  { at: 7 * 60 + 30, what: 'Creatine', note: 'With breakfast', icon: 'sun' },
  { at: 18 * 60, what: 'Upper body', note: 'Training, 45 min', icon: 'dumbbell', training: true },
  { at: 19 * 60, what: 'Protein', note: 'After training', icon: 'shaker' },
  { at: 22 * 60, what: 'Magnesium', note: 'Before bed', icon: 'moon' },
]

/** The sample member's day; the session only while the training plan is on. */
export const showcaseDay = (training: boolean): DayItem[] => DAY.filter((i) => training || !i.training)

export const clock = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`

/* ── Member discounts ─────────────────────────────────────────────────── */

/** One real product's member discount at today's prices, both delivered. */
export interface DealExample {
  name: string
  /** "15% off and free UK delivery". */
  line: string
  price: number
  normal: number
  free: boolean
}

/* ── The words ────────────────────────────────────────────────────────── */

export const HUB_SHOW_COPY = {
  /* The banner */
  bannerTitle: 'Your training,',
  wordPlan: 'planned.',
  wordDay: 'timed to your day.',
  wordTrainer: (name: string) => `answered by ${name}.`,
  bannerLede: 'A weekly plan, your products at the right time, and exclusive member discounts, all in one place.',
  bannerLedeNoDeals: 'Your training and your products, each at the right time, all in one place.',
  viewPlan: 'Your week',
  viewDay: 'Your day',
  viewTrainer: (name: string) => `Ask ${name}`,
  play: 'Play the preview',
  stop: 'Stop the preview',

  /* The week */
  daysLabel: 'Days a week',
  weekLine: (sessions: number, minutes: number) => `${sessions} sessions, about ${minutes} min each`,
  rest: 'Rest',

  /* The day */
  dayDone: (done: number, total: number) => `${done} of ${total} done`,

  /* The trainer */
  askLabel: 'Things members ask',
  ask1: 'Swap an exercise',
  ask1Full: 'I’m not keen on lunges. What can I do instead?',
  ask2: 'Move a day',
  ask2Full: 'Can I move Friday’s session to Sunday?',
  ask3: 'Pick a weight',
  ask3Full: 'How heavy should I start on the bench?',
  replies: (name: string, hours: number) => `${name} replies within ${hours} hours`,

  /* The page: the hero */
  heroTitle: 'Build your week. Watch it land.',
  heroTitleNoPlan: 'Your member hub',
  heroIntro: 'This is the hub’s own plan builder. Change anything and see the week it makes.',
  heroIntroNoPlan: 'Everything you take, and when it’s due, in one place.',
  goalLabel: 'I want to train for',
  kitLabel: 'I’ll train at',
  kitGym: 'A gym',
  kitHome: 'Home',
  kitNone: 'No kit',
  building: 'Building your week',
  yourWeek: 'Your week',
  sessionMinutes: (n: number) => `${n} min`,
  sessionFacts: (moves: number, minutes: number) => `${moves} exercises, about ${minutes} min`,
  tickHint: 'Tick a set as you’d do it in the gym, or swap an exercise you’re not keen on.',
  swap: 'Swap',
  swapLabel: (name: string) => `Swap ${name} for another exercise`,
  swapped: (from: string, to: string) => `${from} swapped for ${to}`,
  setLabel: (n: number, sets: number, name: string) => `Set ${n} of ${sets}, ${name}`,
  sessionDone: 'Session done',
  setsDone: (done: number, total: number) => `${done} of ${total} sets`,
  realPlan: 'Yours is built from all your answers, and stays yours to change.',
  realPlanChecked: (name: string) => `Yours is built from all your answers, and ${name} checks it before you start.`,

  /* The page: the day */
  dayTitle: 'Your day, in order',
  dayBody: 'Drag through an example day. Each product comes up when it’s due.',
  daySlider: 'Time of day',
  dayNow: 'Now',
  dayNext: 'Next',
  dayOver: 'All done until tomorrow',

  /* The page: the trainer */
  trainerTitle: (name: string) => `This is ${name}`,
  trainerFacts: (name: string) => `${name} in numbers`,
  trainerBody: (name: string) => `In your hub, ${name} is a message away. Pick a question to see it typed, then ask your own once you’re in.`,

  /* The page: member discounts */
  dealsTitle: 'Exclusive discounts, only for members',
  dealsBody: 'Members pay less than the shop price. The products you buy each get their own discount in your hub, about a week before they’re due to run out.',
  dealsSlider: 'How much is left',
  dealsLeft: (weeks: number) => (weeks === 0 ? 'Empty' : `About ${weeks} ${weeks === 1 ? 'week' : 'weeks'} left`),
  dealsLeftOf: (name: string, weeks: number) => (weeks === 0 ? `${name}, empty` : `${name}, about ${weeks} ${weeks === 1 ? 'week' : 'weeks'} left`),
  dealsOpen: 'Member price',
  dealsShut: 'Shop price',
  dealsOpenNote: 'Your discount is open, in your hub.',
  dealsShutNote: 'Drag it down to a week left to see the member price.',
  dealsMore: 'More member prices',
  dealsExamples: 'Real examples at today’s prices, with delivery to the UK mainland. Discounts can differ between products.',

  /* The page: joining */
  joinTitle: 'Open your hub',
  joinBar: 'Join',
  joinLoading: 'Getting your details…',
  signOut: 'Sign out',
}

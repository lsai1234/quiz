/**
 * The member hub, shown: the shop's tile and the page behind it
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

/* ── Member prices ─────────────────────────────────────────────────── */

/** One real product: the price on its shop card today, and the member's. Neither includes delivery. */
export interface DealExample {
  id: string
  name: string
  size: string | null
  shop: number
  member: number
}

/* ── The words ────────────────────────────────────────────────────────── */

export const HUB_SHOW_COPY = {
  /* The tile on the shop */
  tileLabel: 'The member hub',
  tileTitle: 'Buy anything. Get 90\u00a0days of the hub free.',
  /** "what to take, how to train and when to save": only what's switched on. */
  explain: (train: boolean, save: boolean) =>
    `Your own private area that shows you ${['what to take', ...(train ? ['how to train'] : []), ...(save ? ['when to save'] : [])].reduce((s, w, i, all) => (i === 0 ? w : `${s}${i === all.length - 1 ? ' and' : ','} ${w}`), '')}.`,
  tabs: 'What’s in the hub',
  tabTake: 'Take',
  tabTrain: 'Train',
  tabSave: 'Save',
  tileCta: 'See what you get',
  tileSmall: 'One-off or monthly, every order counts.',
  tileOwn: (price: string) => `${price} a month without an order.`,
  minutes: (n: number) => `${n} min`,
  saveNoPrices: ['A price of your own on what you buy', 'Ready about a week before you run out', 'Only in the hub'],
  wasNow: (was: string, now: string) => `${was} in the shop, ${now} for members`,

  /* The page, 1: what it is */
  pageTitle: 'The member hub',
  freeTitle: '90\u00a0days free with any order',
  freeBody: 'One-off or monthly, any product. It isn’t a subscription: it ends by itself, and nothing is charged.',
  freeOpenTitle: 'Your hub is open',
  freeOpenBody: 'Everything on this page is waiting in it.',
  shopCta: 'Shop supplements',
  quizCta: 'Take the quiz',
  openCta: 'Open my hub',
  exampleTitle: 'A day in the hub',
  exampleNote: 'An example. Tap to tick things off.',

  /* 2: how you get it free */
  howTitle: 'Any order charges it up',
  onceTitle: 'Buy once',
  onceDays: '90 days',
  onceBody: 'Open for 90 days from your order. Order again and the 90 days start again.',
  monthlyTitle: 'Buy monthly',
  monthlyDays: 'Always on',
  monthlyBody: 'Open while your plan runs, and for 90 days after it ends.',
  steps: [
    ['Order anything', 'Once or every month.'],
    ['Sign in', 'Use the email you ordered with.'],
    ['Your hub is open', 'Set it up around your day.'],
  ],

  /* 3: what you get */
  getTitle: 'What you get',
  takeTitle: 'What to take, and when',
  takeBody: 'Each product you order goes on your day, at the time to take it, with reminders and check-ins. This part comes with an order.',
  trainTitle: 'A training plan',
  trainBody: 'Pick your days and see the week change. Yours is built from your answers, and stays yours to change.',
  trainRun: 'Running a 5K, 10K, half or marathon? Set the day or the time you’d like, and your runs are planned in around your gym days.',
  trainChecked: (name: string) => `${name} checks each new plan. Until then, your hub says it’s waiting.`,
  saveTitle: 'Member-only prices',
  saveBody: 'The products you buy each get a member price in your hub, about a week before they’re due to run out.',
  shopPrice: 'Shop',
  memberPrice: 'Members',
  pricesNote: 'Today’s prices, before delivery. Not every product has a member price.',

  /* 4: the prompt */
  promptTitle: 'Order anything, and it’s yours for 90 days',
  promptBody: 'Free with your order. No hub subscription, nothing to cancel.',

  /* 5: on its own */
  ownTitle: (price: string) => `Not ordering? ${price}\u00a0a\u00a0month on its own`,
  ownHas: 'What it includes',
  ownNot: 'What only comes with an order',
  ownNotLines: ['What to take, and when', 'Reminders', 'Check-ins'],
  ownWhy: 'Those are built from what you’ve bought.',
  ownCta: (price: string) => `Join for ${price} a month`,

  /* 6: quick answers */
  answersTitle: 'Quick answers',
  answers: [
    ['Is the free 90 days a subscription?', 'No. It ends by itself. There’s nothing to cancel and nothing is charged.'],
    ['Which orders count?', 'All of them: any product, one-off or monthly.'],
    ['What happens when I order again?', 'Your 90 days start again from the new order. They don’t add up.'],
    ['What if I’m on a monthly plan?', 'Your hub is free while the plan runs, and for 90 days after it ends.'],
    ['What happens after 90 days?', 'You keep your guide and your order history. The rest opens again with your next order.'],
  ],
  answerPayTitle: 'I pay monthly for the hub. What if I order?',
  answerPay: 'Your next payment waits until the free 90 days are used up.',
  answerPerksTitle: 'Is there anything extra on a monthly plan?',
  perkExtras: 'You can add extras to your next box at your plan saving, with no delivery charge.',
  perkTryNew: (pct: number) => `You can try something new at up to ${pct}% off.`,
  perkGifts: (boxes: number[]) => `There’s a thank-you gift in box ${boxes.join(' and box ')}.`,

  /* Under it all: the hub to play with */
  tryTitle: 'Have a go',
  tryPlanTitle: 'Build a week',

  /* The bar at the foot of the screen */
  barTitle: 'Free for 90 days with any order',
  barOpen: 'Your hub is open',
  barCta: 'Shop',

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

  /* The plan builder */
  tryPlanBody: 'This is the hub’s own plan builder. Change anything and see the week it makes.',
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
  realPlanChecked: (name: string) => `Yours is built from all your answers, and ${name} checks it.`,

  /* The page: the day */
  dayTitle: 'Your day, in order',
  dayBody: 'Drag through an example day. Each product comes up when it’s due.',
  dayWith: 'Comes with an order',
  daySlider: 'Time of day',
  dayNow: 'Now',
  dayNext: 'Next',
  dayOver: 'All done until tomorrow',

  /* The page: the trainer */
  trainerTitle: (name: string) => `This is ${name}`,
  trainerFacts: (name: string) => `${name} in numbers`,
  trainerBody: (name: string) => `In the hub, ${name} is a message away. Pick a question to see it typed, then ask your own once you’re in.`,

  /* The page: joining */
  joinLoading: 'Getting your details…',
  signOut: 'Sign out',
}

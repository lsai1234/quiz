/**
 * The three ways to a stack, named and timed the same everywhere.
 *
 * Ads send people to all three, and the first thing anyone needs is to tell
 * them apart at a glance: who each is for, what it promises and how long it
 * takes. Every button or card that starts one shows its length label, from
 * here. "Quick quiz" and "Amp Consult" are the only names: never "main quiz",
 * "classic" or "traditional".
 *
 * The goal screens' words are templates below, filled from the goal's row in
 * `lib/goals/setup.ts`; nothing about a goal is written into a component.
 */
export const QUICK_QUIZ = {
  name: 'Quick quiz',
  length: 'About 1 minute',
  promise: 'Tell us what you want. We’ll put a box together.',
  forWho: 'For people who know their goals',
} as const

export const AMP_CONSULT = {
  name: 'Amp Consult',
  length: '1 to 6 minutes',
  promise: 'Not sure where to start? Amp works it out from your week.',
  forWho: 'For people who aren’t sure what they need',
} as const

export const FIND_YOUR_MATCH = {
  name: 'Find your match',
  length: '5 questions',
  promise: 'Five quick questions to narrow the shop.',
  forWho: 'For people who know the kind of product they want',
} as const

/** `Quick quiz · about 1 minute`: a name and its length, as a card's label. */
export function withLength(entry: { name: string; length: string }): string {
  return `${entry.name} · ${entry.length.charAt(0).toLowerCase()}${entry.length.slice(1)}`
}

// ── The chooser (`/quiz` with no goal) ──────────────────────────────────────

export const CHOOSER = {
  heading: 'What do you want?',
  help: 'Up to three. The first one you tap leads.',
  length: (n: number) => `${n} quick questions, about 1 minute`,
  start: 'Next',
  pickOne: 'Pick at least one',
  /** The Amp Consult, as the longer way round. */
  deeper: 'Not sure? Go deeper with Amp',
  deeperStart: 'Start with Amp',
  consultHeading: 'Let’s work out what you need',
  shop: 'Shop',
  resume: 'You’ve started already.',
  resumeButton: 'Carry on',
  resumeDone: 'Your box is still here.',
  resumeDoneButton: 'See my box',
  startAgain: 'Start again',
} as const

// ── The shop for someone who came in on a goal (`/shop?goal={slug}`) ─────────

export const SHOP_GOAL_BANNER = {
  heading: (label: string) => `${label}? We’ll build your box`,
  lede: 'Answer a few quick questions and we’ll pick what fits.',
  button: 'Build my box',
  clear: (label: string) => `Clear the ${label} filter`,
} as const

// ── A goal's own screen (`/quiz?goal={slug}`) ───────────────────────────────

export const GOAL_LANDING = {
  heading: (label: string) => `${label}? We’ll build your box`,
  lede: 'Tell us about your week, what you avoid and what you already take. We’ll pick what fits.',
  length: (n: number) => `${n} quick questions, about 1 minute`,
  start: 'Build my box',
  often: 'Often picked',
  /** What comes with it. The training plan is named only while it's switched on. */
  hub: (trainingPlan: boolean) =>
    trainingPlan ? 'Every order comes with 90 days of your member hub: when to take each one, and a training plan checked by Jack.' : 'Every order comes with 90 days of your member hub: when to take each one, and reminders.',
  consult: 'Not sure? Go deeper with Amp',
  browse: 'Just browse the products',
  stack: 'Or a ready-made stack',
} as const

// ── The results page ────────────────────────────────────────────────────────

/** "Built from your quick quiz" / "Built from your Amp Consult". */
export function builtFrom(source: 'quiz' | 'consult'): string {
  return source === 'consult' ? 'Built from your Amp Consult' : 'Built from your quick quiz'
}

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
  promise: 'Pick your goals. Get your stack in about a minute.',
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
  heading: 'How do you want to build your stack?',
  knowGoal: 'I know my goals',
  /** Under the promise: as many as they like, and the first one tapped leads (`primaryGoal`). */
  pickHint: 'Pick as many as you like. Your first pick leads.',
  pickOne: 'Pick at least one goal',
  start: (n: number) => (n === 1 ? 'Continue with 1 goal' : `Continue with ${n} goals`),
  workItOut: 'Help me work it out',
  shopLead: 'I know what I want',
  shop: 'Shop',
} as const

// ── The shop for someone who came in on a goal (`/shop?goal={slug}`) ─────────

export const SHOP_GOAL_BANNER = {
  heading: (name: string) => `A stack built around your ${name} goal`,
  lede: 'Answer a few questions, or let Amp work it out.',
  ledeQuizOnly: 'Answer a few quick questions and we build it around them.',
  button: 'Build my stack',
  clear: (label: string) => `Clear the ${label} filter`,
} as const

// ── A goal's own screen (`/quiz?goal={slug}`) ───────────────────────────────

export const GOAL_LANDING = {
  heading: (name: string) => `A stack for your ${name} goal`,
  trackLine: {
    performance: 'Built around how often you train, how you eat and what you already take.',
    wellbeing: 'Built around your day, your meals and what you already take.',
  },
  often: 'Often in this stack',
  questions: (n: number) => `${n} quick questions · about a minute`,
  /**
   * The member hub line. The price is the founder's hub-on-its-own price, and
   * the line names it only while the hub is on sale on its own; the training
   * plan is named only while the training plan is switched on.
   */
  hub: (price: string | null, trainingPlan: boolean) =>
    `Every order comes with your member hub${price ? ` (${price} a month on its own)` : ''}: your products timed to your day${trainingPlan ? ', and a weekly training plan' : ''}.`,
  choose: 'Choose how to build it',
  quickCard: (n: number) => `You know what you’re after. ${n} quick questions.`,
  consultCard: 'Let Amp work out what suits your week.',
  browse: (name: string) => `Just browse ${name} products`,
  trainToo: 'I train too',
  trainTooOn: 'Training goals added',
  stack: 'A Session Stack for this goal',
  addGoal: 'Add another goal',
} as const

// ── The results page ────────────────────────────────────────────────────────

/** "Built from your quick quiz" / "Built from your Amp Consult". */
export function builtFrom(source: 'quiz' | 'consult'): string {
  return source === 'consult' ? 'Built from your Amp Consult' : 'Built from your quick quiz'
}

/**
 * "Set up your hub" (`/myhub/welcome`): every word, in one place and in the
 * review pack (`welcomeCopyRows`). Product and goal names only: nothing here
 * says what a product does. No pressure: every step can wait.
 */
export const WELCOME_COPY = {
  pageTitle: 'Set up your hub',
  progressLabel: 'Setting up your hub',
  stepOf: (n: number, total: number) => `Step ${n} of ${total}`,
  /** The cell's value for a screen reader: which step, and what it is. */
  stepValue: (n: number, total: number, step: string) => `Step ${n} of ${total}: ${step}`,
  back: 'Back',
  next: 'Next',
  later: 'Do this later',
  saving: 'Saving…',
  failed: 'That didn’t save. Please try again.',
  offline: 'We couldn’t reach your account. Check your connection and try again.',
  loadFailed: 'Your hub didn’t load. Please try again.',
  retry: 'Try again',

  /* ── The steps, by name: beside the cell at the top of each screen ── */
  stepDay: 'Your day',
  stepReady: 'A few questions',
  stepSetup: 'Your week',
  stepTrainer: 'Your trainer',

  /* ── Hello ── */
  helloTitle: (name: string | null) => (name ? `${name}, let’s charge up your hub` : 'Let’s charge up your hub'),
  helloBody: 'Each step fills a bar, and the steps fit everything in your hub to your week. It takes about two minutes, and you can change any of it later.',
  helloList: 'What we’ll set up',
  itemDay: 'Your day',
  itemDayLine: 'When you get up, go to bed and train, so your guide’s times are yours.',
  itemReady: 'A few questions',
  itemReadyLine: 'Seven quick yes-or-no questions, the standard ones before a new training plan.',
  itemTraining: 'Your training plan',
  itemTrainingLine: 'A week of sessions built from your answers, around the kit you have.',
  itemTrainer: (name: string) => `Meet ${name}`,
  itemTrainerLine: (name: string) => `${name} checks your new plan, and makes any change you ask for by hand.`,
  start: 'Let’s go',

  /* ── Your day ── */
  dayTitle: 'Fit your guide to your day',
  dayBody: 'Your guide times each product around when you get up, go to bed and train. Change it whenever your week changes.',
  dayAssumed: 'We’ve started from a typical day. Change anything that isn’t yours.',
  daySave: 'Save my day',
  dayKeep: 'Keep these times',
  /** The day at a glance, above the fields: it moves as they change them. */
  dayWake: 'Up',
  dayTrain: 'Train',
  dayBed: 'Bed',
  dayNoTrain: 'No set time to train',

  /* ── Training ── */
  readyWait: 'Skip training for now',
  readyWaitLine: 'Nothing is saved. Your plan will be waiting in Training when you’re ready.',
  setupBuilt: 'Your plan is built',

  /* ── The trainer ── */
  trainerTitle: (name: string) => `Meet ${name}`,
  trainerChecking: (name: string) => `${name} is checking your new plan now. You’ll see “Checked by ${name}” on it once it’s done.`,
  trainerHowTitle: 'Want something changed?',
  /** How a change happens, in order. */
  trainerHow1: (name: string) => `Tap “Not liking this? Tell ${name}” on any exercise, or on your plan.`,
  trainerHow2: 'Say what’s not right in a tap or two.',
  trainerHow3: (name: string) => `${name} decides what to change. Nothing reaches your plan until ${name} has checked it, and you’ll see “Updated by ${name}” on what changed.`,
  trainerQualified: 'Qualifications',
  /** The example exercise beside the picture of the way in. */
  trainerExample: 'Goblet squat · 3 × 8–10',

  /* ── Done ── */
  doneTitle: 'Your hub is charged',
  doneBody: 'Everything you set up is in your hub now, and you can change any of it there.',
  doneCell: (n: number) => `Charged: ${n} of ${n} set up`,
  donePlaces: 'Where everything lives',
  placeHome: 'Home',
  placeHomeLineTraining: 'Today’s session, and anything else you’re doing.',
  placeHomeLine: 'Today’s products at your times, ticked off as you go.',
  placeTraining: 'Training',
  placeTrainingLine: 'Your week, and workout mode for the gym.',
  placeTrainer: 'Trainer',
  placeTrainerLine: (name: string) => `What you’ve told ${name}, and what changed.`,
  doneCta: 'Go to my hub',
  doneTraining: 'See my plan',

  /* ── On the hub's home, until it's done ── */
  cardEyebrow: 'Your hub',
  cardTitle: 'Finish setting up your hub',
  cardBody: 'Your day, your training plan and more, in a few quick steps.',
  cardCta: 'Set up my hub',
  cardDismiss: 'I’ll do it myself',
} as const

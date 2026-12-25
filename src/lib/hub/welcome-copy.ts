/**
 * The first time in the hub (`/myhub/welcome`), the card on Today until it's
 * done, and the picture of their day: the words around the training setup,
 * whose own are in `lib/training/copy`. In the review pack (`welcomeCopyRows`).
 * No pressure: it can always wait.
 */
export const WELCOME_COPY = {
  later: 'Do this later',
  loadFailed: 'Your hub didn’t load. Please try again.',
  retry: 'Try again',

  /** The day at a glance, above the fields that set it. */
  dayWake: 'Up',
  dayTrain: 'Train',
  dayBed: 'Bed',
  dayNoTrain: 'No set time to train',

  /* ── On Today, until there's a week ── */
  cardTitle: 'Build your training week',
  cardBody: 'Four short screens. You can change anything later.',
  cardCta: 'Build my week',
  cardDismiss: 'Not now',
} as const

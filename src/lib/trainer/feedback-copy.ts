/**
 * "Not liking this? Tell [Name]": the words, for the member and for the
 * founders. One place, in the review pack.
 *
 * The promise is the point: every change to a plan is checked and approved by
 * a real person before it reaches the member. Fitness coaching only: anything
 * that hurts goes to a GP or physio, and nothing here says what a product does.
 */
import { VIDEO_COPY } from './video-copy'

const within = (hours: number) => (hours <= 24 ? `${hours} hours` : `${Math.round(hours / 24)} days`)

export const FEEDBACK_COPY = {
  yourPlan: 'Your plan',

  /* ── The way in ── */
  tellExercise: (name: string) => `Not liking this? Tell ${name}`,
  tellPlan: (name: string) => `Not liking your plan? Tell ${name}`,
  tellPlanLine: (name: string) => `Too hard, too long, too many days? ${name} checks every change by hand.`,

  /* ── The sheet ── */
  titleExercise: (exercise: string) => `What’s not right about ${exercise}?`,
  titlePlan: 'What’s not right about your plan?',
  intro: (name: string) => `Pick what fits, and add a few words if you like. ${name} reads it and decides what to change. Nothing in your plan changes until ${name} has checked it.`,
  reasonsLabel: 'What’s not right',
  reasons: {
    'too-hard': 'Too hard',
    'too-easy': 'Too easy',
    'no-kit': 'I don’t have the kit',
    dislike: 'I don’t enjoy it',
    hurts: 'It hurts',
    'too-long': 'Sessions are too long',
    'too-many-days': 'Too many days',
    other: 'Something else',
  },
  commentLabel: 'Anything to add? (optional)',
  commentPlaceholder: 'For example: my gym doesn’t have a cable machine.',
  hurtsNote: 'If something hurts, stop that exercise. Pain is one for a GP or a physio, and please don’t share medical details here.',
  medical: 'Fitness coaching, not medical advice.',
  send: (name: string) => `Send to ${name}`,
  sending: 'Sending…',
  needSomething: 'Pick what’s not right, or add a few words.',
  tooLong: (max: number) => `Keep it under ${max} characters.`,
  failed: 'That didn’t send. Please try again.',
  limit: 'That’s today’s limit. Try again tomorrow.',
  closed: 'Your hub has closed, so this can’t be sent.',
  gone: 'That part of your plan has changed since. Close this and try again.',
  sentTitle: (name: string) => `${name} has it`,
  sentBody: (name: string, hours: number) =>
    `${name} checks every change by hand, usually within ${within(hours)}. Your plan stays as it is until then, and you’ll see “Updated by ${name}” once it’s done.`,
  done: 'Done',
  cancel: 'Not now',

  /* ── Where it stands ── */
  withTrainer: (name: string) => `With ${name}`,
  withTrainerLine: (name: string) => `${name} is looking at this. Nothing changes until it’s checked.`,
  updatedBy: (name: string) => `Updated by ${name}`,
  keptBy: (name: string) => `${name} replied`,

  /* ── The trainer page, now that questions come from the plan ── */
  howTitle: 'Want something changed?',
  howBody: (name: string) =>
    `Tap “Not liking this?” on any exercise, or on your plan, and tell ${name} what’s not right. ${name} checks every change by hand before it reaches your plan.`,
  howCta: 'Go to your plan',
  earlier: 'Your earlier questions and answers stay here to read.',
  realLine: (name: string) => `Every change to your plan is checked and approved by ${name}, personally. Nothing reaches your plan without a real person saying yes.`,

  /* ── The change in words (founders, and the member's note) ── */
  dayShort: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const,
  lineSwap: (from: string, to: string) => `swap ${from} for ${to}`,
  lineSets: (exercise: string, from: number, to: number) => `${exercise}: ${from} sets to ${to}`,
  lineReps: (exercise: string, from: string, to: string) => `${exercise}: ${from} reps to ${to}`,
  lineMinutes: (from: number, to: number) => `sessions: ${from} minutes to ${to}`,
  lineDays: (from: string, to: string) => `training days: ${from} to ${to}`,
  noteChanged: (lines: readonly string[]) => `Thanks for telling me. I’ve made a change to your plan: ${lines.join('; ')}.`,
  notePain: 'If something hurts, stop that exercise and see a GP or a physio before you go back to it.',
  notePainOnly: VIDEO_COPY.painReply,
  noteNoChange: 'Thanks for telling me. I’ve had a look, and I’m keeping this as it is for now because ',
  logText: (lines: readonly string[]) => lines.join('; ').replace(/^./, (c) => c.toUpperCase()),
  /** Beside "Updated by [Name]" on what changed. */
  afterFeedback: (words: string | null) => (words ? `After your feedback: ${words.toLowerCase()}` : 'After your feedback'),

  /* ── Founders Hub ── */
  inboxBadge: 'Plan feedback',
  suggestionTitle: 'Suggested change',
  suggestionFrom: (source: 'rules' | 'ai') =>
    source === 'ai' ? 'Drafted from their comment with AI help, within the plan’s own rules. Nothing changes until you approve it.' : 'Drafted from what they ticked, by the plan’s own rules. Nothing changes until you approve it.',
  noSuggestion: 'No change drafted: read what they said and decide. Change it yourself below, or keep it as it is.',
  rebuilds: 'This changes their setup, so their week is rebuilt from it.',
  approve: 'Approve and update their plan',
  amend: 'Change it first',
  useSuggestion: 'Use the suggestion as it is',
  keepSend: 'Send, and keep it as it is',
  nothingDifferent: 'Nothing’s different from their plan as it is. Change something, or keep it as it is.',
  painFounders: 'They said it hurts. The note points them to a GP or physio: coaching, not medical advice.',
  said: (who: string) => `${who} said:`,
  failedDecide: 'That didn’t save. Nothing has changed: try again.',
  modeLabel: 'What happens to their plan',
  modeChange: 'Change it',
  modeChangeSub: (suggested: boolean) => (suggested ? 'As suggested, or amended' : 'Your own change'),
  modeKeep: 'Keep it as it is',
  modeKeepSub: 'With a note saying why',
  keep: 'Keep it as it is',
  noteLabel: 'Your note to them',
  noteHint: (name: string) => `Goes out as ${name}, with “Updated by ${name}” on the change. Coaching, not medical advice.`,
  keepNeedsNote: 'Say why, in a few words: they see it.',
  gonePlan: 'Their plan has moved on since, so this no longer fits. Change it yourself, or keep it as it is.',
  resolvedChanged: 'Changed',
  resolvedKept: 'Kept as it was',
} as const

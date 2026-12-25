/**
 * The words of "Ask your trainer": a real person, one of the founders,
 * answering members' questions about their training in the hub. Scripted,
 * one file, in the review pack (`trainerCopyRows`).
 *
 * Every line says plainly that a person answers, never a bot. Nothing here
 * says what a product does, and the trainer coaches fitness: injuries, pain
 * and health conditions go to a GP or physio.
 */

const within = (hours: number) => (hours <= 24 ? `${hours} hours` : `${Math.round(hours / 24)} days`)

export const TRAINER_COPY = {
  /* ── In the hub ── */
  title: 'Your trainer',
  realPerson: 'A real person, not a bot',
  atAGlance: (name: string) => `${name} at a glance`,
  realLine: (name: string) => `${name} answers and makes changes by hand. A real person, not a bot.`,
  replyWithin: (hours: number) => `Usually answers within ${within(hours)}`,
  intro: (name: string) => `Not liking something in your plan? Tell ${name} from the exercise or the plan, and ${name} makes the change by hand.`,
  empty: 'Nothing here yet. When something in your plan isn’t right, tell your trainer from the plan.',
  starters: ['How heavy should I start in my first week?', 'What should I do if I miss a session?', 'Can I swap a gym session for a run?'],
  starterLabel: 'Not sure where to start?',
  composerLabel: 'Your question',
  placeholder: 'What would you like to ask?',
  send: 'Send question',
  sending: 'Sending…',
  sent: 'Sent. The answer will appear here.',
  waiting: (name: string) => `${name} has your feedback`,
  left: (n: number) => `${n} question${n === 1 ? '' : 's'} left today`,
  limit: 'That’s today’s questions. Ask again tomorrow.',
  tooLong: (max: number) => `Keep it under ${max} characters.`,
  failed: 'That didn’t send. Please try again.',
  medical: 'Fitness coaching, not medical advice. For an injury, pain or a health condition, see your GP or a physio first, and please don’t share medical details here.',
  about: (what: string) => `About: ${what}`,
  askAbout: (name: string) => `Not liking this? Tell ${name}`,
  video: 'Watch the video',
  you: 'You',
  closed: 'Your hub has closed, so your trainer can’t take feedback on your plan just now. Everything here stays to read.',
  notOpen: (monthly: number) => `Your hub isn’t open yet. It opens with any order, for 90 days each time, or for £${monthly} a month on its own.`,
  closedShop: 'Go to the shop',
  notOpenOrder: 'Your hub isn’t open yet. It opens with any order, for 90 days each time.',
  offTitle: 'Your trainer',
  offBody: 'Your trainer isn’t taking feedback right now. Everything else in your hub is just where you left it.',
  backToHub: 'Back to your hub',
  today: 'Today',
  yesterday: 'Yesterday',
  clearAbout: 'Remove',
  /* ── The trainer's check of a plan ── */
  planChecking: (name: string) => `${name} is checking your plan`,
  planCheckingLine: (name: string, hours: number) => `Usually within ${within(hours)}. Start whenever you like; if something isn’t right, tell ${name} from the plan.`,
  planChecked: (name: string) => `Checked by ${name}`,
  planCheckedLine: (name: string) => `${name}, our in-house fitness expert, has checked this plan. Change any part of it yourself, or tell ${name} what isn’t working.`,
  planNoteAbout: 'Your training plan',
  askAboutPlan: (name: string) => `Not liking your plan? Tell ${name}`,
  revealChecked: (name: string) => `Every plan is checked by ${name}, our in-house fitness expert, and yours to change.`,
  planEmailSubject: (name: string) => `${name} checked your training plan`,
  planEmailIntro: (firstName: string | null, name: string) => `${firstName ? `Hi ${firstName}, ` : ''}${name} has checked your training plan and left you a note in your member hub.`,
  planEmailCta: 'Read the note',
  /* ── On the hub's home ── */
  homeTitle: 'Your trainer',
  homeAsk: 'Go to your plan',
  homeOpen: 'Open the chat',
  homeAnswered: (name: string) => `${name} answered`,
  homeWaiting: (name: string) => `${name} has your feedback`,
  unread: (n: number) => `, ${n} new answer${n === 1 ? '' : 's'}`,
  newBadge: 'New answer',
  /* ── On the reveal ── */
  revealEyebrow: 'Your fitness expert',
  revealTitle: (name: string) => `Plans checked by ${name}, a real fitness expert`,
  revealBody: (name: string) => `Not liking something in your training plan? Tell ${name} from your hub. A real person reads it and decides what to change, not a bot. You can change any of it yourself too.`,
  revealVideo: 'You’ll see who made every change to your plan, and why.',
  revealBadge: 'Real person',
  /* ── Emails ── */
  replySubject: (name: string) => `${name} answered your question`,
  replyPreheader: 'Your answer is waiting in your member hub.',
  replyHeading: (name: string) => `${name} answered your question`,
  replyIntro: (firstName: string | null, name: string) => `${firstName ? `Hi ${firstName}, ` : ''}${name} has answered your question in your member hub.`,
  replyCta: 'Read the answer',
  questionSubject: (firstName: string | null) => `New question from ${firstName ?? 'a member'}`,
  questionPreheader: 'A member is waiting for your answer in the Founders Hub.',
  questionHeading: 'A member asked you a question',
  questionIntro: (firstName: string | null, about: string | null) => `${firstName ?? 'A member'} has sent a question${about ? ` about ${about}` : ''}. Answer it in the Founders Hub.`,
  questionCta: 'Open the inbox',
  /* ── Coaching tools: context, ratings, honest signals, the welcome ── */
  contextLine: (c: { set: number | null; of: number | null; kg: number | null; reps: number | null; felt: 'easy' | 'right' | 'hard' | null }) =>
    [c.set ? (c.of ? `Set ${c.set} of ${c.of}` : `Set ${c.set}`) : null, c.kg ? `${c.kg} kg${c.reps ? ` × ${c.reps}` : ''}` : c.reps ? `${c.reps} reps` : null, c.felt ? { easy: 'felt easy', right: 'felt about right', hard: 'felt hard' }[c.felt] : null]
      .filter(Boolean)
      .join(' · '),
  rateHelpful: 'Helpful',
  rateNotQuite: 'Not quite',
  rateThanks: 'Thanks, noted.',
  rateNotQuiteThanks: 'Thanks. If something in your plan still isn’t right, tell your trainer from the plan.',
  notQuitePrefill: 'About your last answer: ',
  readBy: (name: string) => `${name} has read this`,
  medianReply: (hours: number) => `Usually answers in about ${hours < 1 ? 'an hour' : hours < 24 ? `${Math.round(hours)} hour${Math.round(hours) === 1 ? '' : 's'}` : `${Math.round(hours / 24)} day${Math.round(hours / 24) === 1 ? '' : 's'}`} (the middle of the last 30 days)`,
  answersOn: (name: string, days: string) => `${name} answers ${days}`,
  welcomeLabel: (name: string) => `A welcome ${name} sends every new member`,
  firstQuestion: 'Ask your first question',
  changeNote: (exercise: string, reason: string) => `I’ve changed ${exercise} in your plan. ${reason}`,
  qualifications: (q: string) => `Qualified: ${q}`,
} as const

/** Longest question a member can send, and longest answer. */
export const MEMBER_MAX = 1000
export const TRAINER_MAX = 4000

/**
 * The email test's words: the gate before the stack. One place, so the screens
 * and the tests say the same thing.
 * No health claims: product names only.
 */

export const STACK_EMAIL_COPY = {
  eyebrow: 'Your stack is ready',
  heading: 'Pop your email in to see it',
  intro: 'One quick step, then your stack is right here.',
  label: 'Email',
  marketing: 'Send me news and offers from CHRGD too. You can stop them any time.',
  button: 'Show my stack',
  sending: 'Showing your stack…',
  invalid: 'That doesn’t look like an email address. Check it and try again.',
  failed: 'We couldn’t save that just now. Try again in a moment.',
  privacy: 'We won’t email you unless you tick the box.',
  privacyLink: 'Privacy notice',
} as const

/**
 * From 1 January (`giveawayOver`): the email step is "Save your stack", never
 * required. News and offers are a separate box, unticked. Nothing is emailed
 * while the stack emails are off (`lib/notify` `EMAILS_OFF`), so the words
 * promise nothing but keeping it.
 */
export const SAVE_STACK_COPY = {
  eyebrow: 'Your stack is ready',
  heading: 'Save your stack',
  intro: 'Leave your email and we’ll keep this stack with it.',
  label: 'Email',
  marketing: 'Email me member deals and new stacks. Unsubscribe any time.',
  button: 'Save my stack',
  sending: 'Saving…',
  skip: 'Not now',
  saved: 'Saved. Your stack is kept with your email.',
  invalid: STACK_EMAIL_COPY.invalid,
  failed: STACK_EMAIL_COPY.failed,
  privacy: STACK_EMAIL_COPY.privacy,
  privacyLink: STACK_EMAIL_COPY.privacyLink,
} as const

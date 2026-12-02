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
  // The copy of their stack by email (`email.ts`): switched off for now and never sent; kept until the founders decide.
  emailSubject: 'Your CHRGD stack',
  emailPreheader: 'Your products, and a link back to your stack.',
  emailHeading: 'Your stack',
  emailIntro: 'Here’s what Amp picked for you.',
  emailLinkNote: 'The link opens your stack where you left off, on the device you took the quiz on. On another one, take the quiz again: it takes about two minutes.',
  emailCta: 'Open my stack',
} as const

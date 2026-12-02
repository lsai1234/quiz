/**
 * The email test's words: the gate before the stack, and the copy of the stack
 * it sends. One place, so the review pack and the screens say the same thing.
 * No health claims: product names only.
 */

export const STACK_EMAIL_COPY = {
  eyebrow: 'Your stack is ready',
  heading: 'Where should we send it?',
  intro: 'Pop your email in to see your stack. We’ll send you a copy too, with your products and a link back to it.',
  label: 'Email',
  marketing: 'Send me news and offers from CHRGD too. You can stop them any time.',
  button: 'Show my stack',
  sending: 'Showing your stack…',
  invalid: 'That doesn’t look like an email address. Check it and try again.',
  failed: 'We couldn’t save that just now. Try again in a moment.',
  privacy: 'We only use your email to send you your stack, and news if you tick the box.',
  privacyLink: 'Privacy notice',
  // The email itself.
  emailSubject: 'Your CHRGD stack',
  emailPreheader: 'Your products, and a link back to your stack.',
  emailHeading: 'Your stack',
  emailIntro: 'Here’s what Amp picked for you.',
  emailLinkNote: 'The link opens your stack where you left off, on the device you took the quiz on. On another one, take the quiz again: it takes about two minutes.',
  emailCta: 'Open my stack',
} as const

/** Signing in with a code, and choosing a password later. In the review pack with the hub's words. */
export const SIGN_IN_COPY = {
  /** From an order: one button, nothing to fill in. */
  openTitle: 'Your member hub',
  openLine: (to: string) => `Your order is waiting in it. We’ll email a 6-digit code to ${to}, and that’s how you get in. No password needed.`,
  openCta: 'Open my hub',
  codeSend: 'Email me a code',
  codeSent: (to: string | null) => `We’ve sent a code to ${to ?? 'your email'}. It can take a minute, so check your junk folder too.`,
  codeAgain: 'We’ve sent another. Only the newest one works.',
  codeLabel: '6-digit code',
  codeEnter: 'Open my hub',
  codeResend: 'Send another code',
  codeInstead: 'Email me a code instead',
  passwordInstead: 'Use a password instead',
  otherEmail: 'Use another email',

  /** Paid for, or signed in with a code, with no password yet. */
  passwordTitle: 'Choose a password',
  passwordLine: 'If you’d like one. You can always sign in with a code sent to your email.',
  passwordLabel: 'Password, 8 characters or more',
  passwordSave: 'Save my password',
  passwordDone: 'Saved. Use it with your email to sign in.',
  passwordFailed: 'That didn’t save. Try again.',
  passwordAfter: 'No password needed now. You can choose one after you’ve paid.',
} as const

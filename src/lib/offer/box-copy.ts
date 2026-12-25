/**
 * The words on "Your box" (the clarity pass, part 2): the selection that
 * replaced Essentials / Standard / Complete. Scripted, one file, in the review
 * pack (`boxCopyRows`). Nothing here says what a product does: a row's reason
 * is the consult's claims-aware reason or the quiz's "Built from your answers"
 * line, both already through the claims maps. Where neither may be said, the
 * row says only that the answers picked it (`picked`), and Details has the
 * rest.
 */
import { formatGBP } from '@/lib/stack-blueprint/pricing'

export const BOX_COPY = {
  /** The list's name for a screen reader; the page's own heading is the box's name. */
  heading: 'Your box',
  /** Under the box's name: their goals, as they picked them. */
  youPicked: (goals: readonly string[]) => `You picked: ${goals.map((g) => g.charAt(0).toLowerCase() + g.slice(1)).join(', ')}.`,
  /** A row's reason when no approved line may be said beside the product. */
  picked: 'Picked from your answers.',
  /** A row they added themselves. */
  added: 'You added this.',
  /** The switch's name for a screen reader. */
  switchLabel: (product: string) => `${product} in your box`,
  details: 'Details',
  flavour: (product: string) => `Flavour of ${product}`,
  soldOut: 'sold out',
  empty: 'Switch on at least one product to make your box.',
  /** The products that are off, in one row. */
  addMore: 'Add something else',
  add: (product: string) => `Add ${product}`,
  /** Under it, once the box has a saving. */
  saving: (label: string) => `You’ve got ${label}.`,
  onceSub: 'One pack of each',
  monthlySub: 'Sent as you run out',
  noMinimum: 'No minimum term.',
  sameMonth: (oneOff: number) => `The same month as one-offs would be ${formatGBP(oneOff)}.`,
  ctaOnce: (total: number) => `Get my box · ${formatGBP(total)}`,
  ctaMonthly: (monthly: number) => `Start monthly · ${formatGBP(monthly)} a month`,
  ctaFree: 'Place my free order',
  going: 'Taking you to secure checkout…',
  /** Under the button: the button's price is the goods, as checkout's total is. */
  delivery: (charge: number) => (charge > 0 ? `+${formatGBP(charge)} delivery` : 'Free delivery included'),
  /** The monthly option's badge. */
  monthlyBadge: (pct: number) => `${pct}% off`,
  /** Why there's no monthly option: the box is under the minimum, or nothing in it comes monthly, or a code. */
  monthlyMin: (min: number, now: number) => `Monthly starts at ${formatGBP(min)} a month, and this box comes to ${formatGBP(now)}, so it’s a one-off.`,
  monthlyNone: 'Nothing in this box comes monthly, so it’s a one-off.',
  monthlyCode: 'Your code is for a one-off order, so there’s no monthly option with it.',
  /** The folded rows. */
  rows: {
    ampFound: 'What Amp found',
    contents: 'What’s in each one',
    when: 'When to take them',
    monthly: 'How monthly works',
    one: 'Just want one?',
    email: 'Email me this box',
  },
  lands: 'What lands each month',
  quantities: 'Change quantities',
  justOneLine: (product: string, total: number) => `Start with the ${product}. ${formatGBP(total)}, delivered, one-off.`,
  justOneCta: (product: string) => `Get the ${product}`,
  /** The receipt's subscribe-and-save row (a partner's free box). */
  receiptSave: (n: number) => `Your box · ${n} product${n === 1 ? '' : 's'} · Subscribe & Save`,
  /** The dark bar, following the box. It goes to the choice of one-off or monthly; it never pays. */
  stickyOnce: 'Your box · one-off',
  stickyMonthly: 'Your box · monthly',
  products: (n: number) => `${n} product${n === 1 ? '' : 's'}`,
  continue: 'Continue',
  changeAnswers: 'Change my answers',
  /** The page's small print. */
  gp: 'Food supplements are not a substitute for a varied diet or medical care. Consult your GP before use if you are pregnant, breastfeeding, or taking prescribed medication (including HRT).',
  hubTerms: 'Member hub terms',
} as const

/** "Email me this box": sent once, when they ask. */
export const EMAIL_BOX_COPY = {
  label: 'Email',
  note: 'We’ll send this box once. Nothing else unless you tick below.',
  marketing: 'Send me news and offers too. I can stop them any time.',
  button: 'Send it',
  sending: 'Sending…',
  sent: 'Sent. It’s in your inbox.',
  invalid: 'That doesn’t look like an email address. Check it and try again.',
  failed: 'We couldn’t send that just now. Try again in a moment.',
  privacyLink: 'Privacy notice',
} as const

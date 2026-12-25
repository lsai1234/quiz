import type { StopReason } from '@/lib/consult/circuit'
import type { AgeBracket, Gender } from '@/lib/types'
import type { AvoidId, QuickStepId, WeekId } from './quiz'

/** Every word of the Quick quiz: one heading and one line of help a screen. */
export const QUICK_COPY = {
  steps: {
    goals: { title: 'What do you want?', help: 'Up to three. The first one you tap leads.' },
    'follow-up': { title: 'Getting to sleep, or staying asleep?', help: 'It changes what we pick for nights.' },
    week: { title: 'What’s your week like?', help: 'Pick any that fit.' },
    avoid: { title: 'Anything you avoid?', help: 'We’ll leave it out of your box.' },
    supps: { title: 'What do you already take?', help: 'We won’t send you a second one.' },
    personal: { title: 'About you', help: 'Only your age is needed.' },
    safety: { title: 'Does any of this apply?', help: 'So your box only has things that suit you.' },
  } satisfies Record<QuickStepId, { title: string; help: string }>,

  progress: (at: number, of: number) => `${at} of ${of}`,
  back: 'Back',
  next: 'Next',
  seeBox: 'See my box',

  training: 'Training',
  everyday: 'Everyday',
  three: 'That’s three. Tap one to take it off.',

  days: 'How many days?',
  daysAria: (n: string) => `${n} ${n === '1' ? 'day' : 'days'} a week`,
  meals: 'Most of my meals are',
  nothing: 'Nothing',
  nothingYet: 'Nothing yet',
  fits: (n: number) => (n === 1 ? '1 product still fits' : `${n} products still fit`),
  /** Said when too few products are marked for something to filter on it. */
  cantCheck: (what: string[]) => `Avoiding ${what.join(' or ')}? We can’t check that for you yet, so read each label.`,

  age: 'Your age',
  name: 'First name',
  nameHint: 'Optional. It goes on your box.',
  sex: 'Sex (optional)',

  none: 'None of these',
  some: 'Yes, some do',
  someHint: 'We’ll ask which, and ask before we use your answer.',
  which: 'Which ones?',
  consent: 'Use my answers here to keep unsuitable products out of my box.',
  consentHint: 'It’s health information, so only with your say-so. We never share it, use it for marketing or send it to AI.',
  consentMore: 'How we use it',
  privacy: 'Privacy notice',
  decline: 'I’d rather not say',

  needs: {
    goals: 'Pick at least one',
    'follow-up': 'Pick the closest one',
    week: 'Pick at least one',
    days: 'Pick how many days',
    avoid: 'Pick one, or “Nothing”',
    meals: 'Pick how you mostly eat',
    supps: 'Pick one, or “Nothing yet”',
    personal: 'Pick your age',
    safety: 'Pick one to carry on',
    which: 'Tick the ones that apply',
    consent: 'Tick the box so we can use your answer',
  },

  change: 'Change my answer',
  shop: 'Go to the shop',
} as const

export const WEEK_LABEL: Record<WeekId, string> = {
  none: 'I don’t train',
  gym: 'Gym',
  running: 'Running',
  classes: 'Classes or sport',
}

export const AVOID_LABEL: Record<AvoidId, string> = {
  dairy: 'Dairy',
  gluten: 'Gluten',
  meat: 'Meat and fish',
  animal: 'All animal products',
  caffeine: 'Caffeine',
}

export const MEALS: { value: 'clean' | 'mostly-good' | 'inconsistent'; label: string }[] = [
  { value: 'clean', label: 'Cooked' },
  { value: 'mostly-good', label: 'A mix' },
  { value: 'inconsistent', label: 'Grabbed' },
]

/** Only things whose answer takes a product out of the box. */
export const TAKES: { id: string; label: string }[] = [
  { id: 'protein', label: 'Protein powder' },
  { id: 'creatine', label: 'Creatine' },
  { id: 'pre-workout', label: 'Pre-workout' },
  { id: 'multivitamin', label: 'Multivitamin' },
  { id: 'vitamin-d', label: 'Vitamin D' },
  { id: 'omega-3', label: 'Omega-3 or fish oil' },
  { id: 'magnesium', label: 'Magnesium' },
  { id: 'vitamin-c', label: 'Vitamin C' },
]

export const SLEEP_OPTIONS: { id: string; label: string }[] = [
  { id: 'switch-off', label: 'Getting to sleep' },
  { id: 'wake-night', label: 'Staying asleep' },
  { id: 'wake-tired', label: 'I sleep, but wake up tired' },
  { id: 'fine', label: 'Neither, I sleep fine' },
]

export const AGES: { id: AgeBracket | 'under-18'; label: string }[] = [
  { id: 'under-18', label: 'Under 18' },
  { id: '16-24', label: '18 to 24' },
  { id: '25-34', label: '25 to 34' },
  { id: '35-44', label: '35 to 44' },
  { id: '45+', label: '45 or over' },
]

export const SEXES: { value: Gender; label: string }[] = [
  { value: 'female', label: 'Female' },
  { value: 'male', label: 'Male' },
  { value: 'nonbinary', label: 'Other' },
]

/** The Amp Consult's rule (`consult/circuit.ts`), in the quiz's own voice. */
export const QUICK_STOP: Record<StopReason, { title: string; body: string; who: string }> = {
  pregnancy: {
    title: 'Let’s pause here',
    body: 'Thanks for telling us. During pregnancy and breastfeeding, and while you’re trying, your needs are different, so we won’t suggest a box.',
    who: 'Your midwife, GP or pharmacist can tell you which supplements are right for you.',
  },
  'kidney-liver': {
    title: 'Let’s pause here',
    body: 'Thanks for telling us. With a kidney or liver condition, supplements need a proper look first, so we won’t suggest a box.',
    who: 'Your GP is the right person to ask about what’s safe for you.',
  },
  'under-18': {
    title: 'Come back at 18',
    body: 'getCHRGD is for adults, so we can’t build you a box. We haven’t kept anything you told us.',
    who: 'If you’re thinking about supplements, talk to a pharmacist or your GP.',
  },
  declined: {
    title: 'That’s fine',
    body: 'Without that answer we can’t check a box is safe for you, so we won’t build one. We haven’t kept anything about your health.',
    who: 'You can still look round the shop, and a pharmacist can help you choose.',
  },
}


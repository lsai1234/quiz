/** Members' reminders: the switches on You, and the notifications themselves. No pressure: it says what's on, never what was missed. */
import type { ReviewRow } from '@/lib/consult/review-pack'
import { copyRows } from '@/lib/consult/copy-rows'

export const REMINDER_COPY = {
  title: 'Reminders',
  intro: 'On this phone, only for what you turn on. All off to start with.',
  take: 'What to take',
  takeLine: 'In the morning, today’s products and when to take each',
  training: 'Training days',
  trainingLine: 'In the morning, on days with a session',
  replies: (trainer: string) => `When ${trainer} replies`,
  repliesLine: 'It says there’s a reply, not what it says',
  installTitle: 'Put your hub on your Home Screen first',
  installWhy: 'iPhones only allow notifications from there. It opens like an app.',
  installSteps: ['Open this page in Safari.', 'Press Share, then Add to Home Screen.', 'Open getCHRGD from your Home Screen, sign in, and come back here.'],
  blocked: 'Notifications are blocked for this site. Allow them in your phone or browser settings, then come back.',
  unsupported: 'This browser can’t show notifications. Try your phone, or another browser.',
  stop: 'Turn off on this phone',
  test: 'Send me a test',
  tested: 'Sent. It should show in a moment.',
  failed: 'That didn’t work. Try again.',
  loading: 'Checking this phone…',

  takeTitle: (n: number) => (n === 1 ? 'Today: 1 product to take' : `Today: ${n} products to take`),
  takeBody: (items: { name: string; when: string }[]) => items.map((i) => `${i.name}, ${i.when}`).join('. ') + '.',
  trainingTitle: (session: string) => `Today: ${session}`,
  trainingBody: (time: string | null, minutes: number) => (time ? `${time}, about ${minutes} minutes.` : `About ${minutes} minutes, whenever suits.`),
  trainingAlso: (others: string) => `Also today: ${others}.`,
  replyTitle: (trainer: string) => `${trainer} has replied`,
  replyBody: 'Open your hub to read it.',
  testTitle: 'Reminders are on',
  testBody: 'They’ll arrive like this.',
}

export function reminderCopyRows(): ReviewRow[] {
  return copyRows('Reminders wording', 'My Hub → You → Reminders, and the notifications on their phone. "[Name]" stands for the trainer’s name set in Settings', REMINDER_COPY, {
    replies: ['[Name]'],
    takeTitle: [2],
    takeBody: [[{ name: 'Creatine', when: '7:30am' }, { name: 'Whey', when: 'after training' }]],
    trainingTitle: ['Upper body'],
    trainingBody: ['6pm', 45],
    trainingAlso: ['Easy run'],
    replyTitle: ['[Name]'],
  })
}

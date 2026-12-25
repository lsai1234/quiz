/**
 * Every test view (Founders Hub → Settings → Test views), grouped as the page
 * lists them. Safe in the browser. Each opens through
 * `/api/portal/test-views/open?view=<id>`, which sets up its sample data and
 * sends the founder's tab on to the page itself.
 *
 *   link     a page that needs no account: the quiz, a results page, the shop
 *   member   signs this browser in as a sample member first (`./members`)
 *   page     a founders' page (emails, the trainer inbox's samples)
 */
export type TestViewKind = 'link' | 'member' | 'page'

export interface TestViewDef {
  id: string
  group: string
  label: string
  /** One line on what it shows. */
  note: string
  kind: TestViewKind
  /** For `link` and `page`: where it opens. For `member`: the scenario's landing page. */
  href: string
  /** For `member`: the sample member it signs in as. */
  scenario?: SampleScenario
}

export type SampleScenario =
  | 'none'
  | 'oneoff-day10'
  | 'deals-open'
  | 'closing-soon'
  | 'closed'
  | 'monthly-active'
  | 'monthly-paused'
  | 'monthly-past-due'
  | 'monthly-leaving'
  | 'hub-paying'
  | 'hub-free-days'
  | 'hub-cancelled'
  | 'plan-waiting'
  | 'plan-midweek'
  | 'trainer-waiting'
  | 'trainer-approved'
  | 'trainer-answered'
  | 'trainer-video'
  | 'plan-programme'
  | 'plan-running'
  | 'plan-running-on'
  | 'welcome-new'
  | 'welcome-later'
  | 'day-weekends'

export const SAMPLE_SCENARIOS: SampleScenario[] = [
  'none',
  'oneoff-day10',
  'deals-open',
  'closing-soon',
  'closed',
  'monthly-active',
  'monthly-paused',
  'monthly-past-due',
  'monthly-leaving',
  'hub-paying',
  'hub-free-days',
  'hub-cancelled',
  'plan-waiting',
  'plan-midweek',
  'trainer-waiting',
  'trainer-approved',
  'trainer-answered',
  'trainer-video',
  'plan-programme',
  'plan-running',
  'plan-running-on',
  'welcome-new',
  'welcome-later',
  'day-weekends',
]

/** The sample people on the results page. */
export type SamplePerson = 'gym' | 'runner' | 'wellbeing' | 'vegan' | 'consult'
export const SAMPLE_PEOPLE: SamplePerson[] = ['gym', 'runner', 'wellbeing', 'vegan', 'consult']

const results = (person: SamplePerson, plan: 'oneoff' | 'monthly') => `/quiz?test=results&person=${person}&plan=${plan}`
const member = (id: string, group: string, label: string, note: string, scenario: SampleScenario, href = '/myhub'): TestViewDef => ({ id, group, label, note, kind: 'member', href, scenario })

export const TEST_VIEWS: TestViewDef[] = [
  { id: 'quiz-performance', group: 'Quiz', label: 'Classic quiz · performance', note: 'From the first question, on the performance track', kind: 'link', href: '/quiz?quizArm=v1&test=quiz&track=performance' },
  { id: 'quiz-wellbeing', group: 'Quiz', label: 'Classic quiz · everyday wellness', note: 'From the first question, on the wellness track', kind: 'link', href: '/quiz?quizArm=v1&test=quiz&track=wellbeing' },
  { id: 'quiz-adaptive', group: 'Quiz', label: 'Adaptive quiz', note: 'The newer quiz, from the first question', kind: 'link', href: '/quiz?quizArm=v2&test=quiz' },
  { id: 'quiz-consult', group: 'Quiz', label: 'Amp Consult', note: 'The consult, founders only', kind: 'link', href: '/quizv2' },
  { id: 'quiz-hub', group: 'Quiz', label: 'Quiz after joining the hub', note: 'Ends in the hub, not the results page; nothing is saved', kind: 'link', href: '/quiz?then=hub&test=quiz' },

  { id: 'results-gym', group: 'Results page', label: 'Gym-goer · one-off', note: 'Muscle and strength, trains four days', kind: 'link', href: results('gym', 'oneoff') },
  { id: 'results-gym-monthly', group: 'Results page', label: 'Gym-goer · monthly', note: 'The same stack on the monthly plan', kind: 'link', href: results('gym', 'monthly') },
  { id: 'results-runner', group: 'Results page', label: 'Runner · one-off', note: 'Endurance and recovery', kind: 'link', href: results('runner', 'oneoff') },
  { id: 'results-wellbeing', group: 'Results page', label: 'Wellness first · one-off', note: 'Sleep, energy and focus on the wellness track', kind: 'link', href: results('wellbeing', 'oneoff') },
  { id: 'results-vegan', group: 'Results page', label: 'Vegan and caffeine-free · monthly', note: 'Dietary and stimulant exclusions at work', kind: 'link', href: results('vegan', 'monthly') },
  { id: 'results-consult', group: 'Results page', label: 'Consult stack with a pharmacist’s note', note: 'Sample consult answers on blood thinners', kind: 'link', href: results('consult', 'oneoff') },
  { id: 'results-email-asked', group: 'Results page', label: 'Email test · asked for an email', note: 'The group that gives an email before their stack shows, on or off. In a test view nothing is saved', kind: 'link', href: `${results('gym', 'oneoff')}&emailGate=asked` },

  member('after-confirmation-oneoff', 'After ordering', 'Order confirmation · one-off', 'The page after paying for a one-off box', 'oneoff-day10', '/order/confirmation?order=sample_oneoff-day10_1'),
  member('after-confirmation-monthly', 'After ordering', 'Order confirmation · monthly', 'The page after the first monthly box', 'monthly-active', '/order/confirmation?order=sample_monthly-active_1'),
  member('after-guide', 'After ordering', 'Stack guide', 'The guide and its image, with reminders', 'oneoff-day10', '/stack-guide/{guide}'),
  member('after-checkin', 'After ordering', 'Amp check-in', 'The two-weekly check-in, from the hub (its email is switched off for now)', 'oneoff-day10', '/checkin/{guide}'),

  member('welcome-start', 'Set up your hub', 'From the start', 'Just ordered: what they’re after, how they’d like to run, their days, then their week already built', 'welcome-new', '/myhub/welcome?from=arrived'),
  member('welcome-later', 'Set up your hub', 'Left for later', 'Said “Do this later”: Today offers it until there’s a week', 'welcome-later'),
  member('day-weekends', 'Set up your hub', 'Your day · weekends different', 'A lie-in and a 1am bedtime at the weekend; “Change your day” opens with the week and the short-night note', 'day-weekends', '/myhub?set=day'),

  member('hub-none', 'Member hub', 'Never ordered', 'Signed in with no order yet', 'none'),
  member('hub-day10', 'Member hub', 'One-off buyer, day 10', 'Today: what to take, and a line for anything waiting', 'oneoff-day10'),
  member('hub-deals', 'Member hub', 'Member prices open', 'Day 55: deals ready to buy, on Stack', 'deals-open', '/myhub/stack'),
  member('hub-closing', 'Member hub', 'Closing soon', 'Day 85 of 90', 'closing-soon'),
  member('hub-closed', 'Member hub', 'Closed', 'The 90 days have ended', 'closed'),
  member('hub-monthly', 'Member hub', 'Monthly subscriber', 'Today for someone on a plan', 'monthly-active'),
  member('hub-monthly-stack', 'Member hub', 'Monthly subscriber · Stack', 'The next box, the plan’s controls, orders and tracking', 'monthly-active', '/myhub/stack'),
  member('hub-monthly-paused', 'Member hub', 'Monthly · paused', 'A paused plan', 'monthly-paused'),
  member('hub-monthly-failed', 'Member hub', 'Monthly · card failed', 'A payment Stripe is retrying, on Stack', 'monthly-past-due', '/myhub/stack'),
  member('hub-monthly-leaving', 'Member hub', 'Monthly · leaving', 'Leaving on their next free date, on Stack', 'monthly-leaving', '/myhub/stack'),
  member('hub-only-paying', 'Member hub', 'Hub on its own · paying', '£10 a month, no order: membership on You', 'hub-paying', '/myhub/you'),
  member('hub-only-free', 'Member hub', 'Hub on its own · on free days', 'An order’s free days are holding the payment', 'hub-free-days'),
  member('hub-only-cancelled', 'Member hub', 'Hub on its own · cancelled', 'Open to the end of the month paid', 'hub-cancelled'),

  member('training-waiting', 'Training and trainer', 'New plan waiting for its check', 'Just built, waiting for the trainer', 'plan-waiting', '/myhub/training'),
  member('training-midweek', 'Training and trainer', 'Checked plan mid-week', 'Two sessions done, lifts logged', 'plan-midweek', '/myhub/training'),
  member('training-workout', 'Training and trainer', 'Workout mode', 'Today’s session, one set at a time', 'plan-midweek', '/myhub/training?workout=next'),
  member('training-programme', 'Training and trainer', 'Programme, goal and a missed session', 'Programmes on: week 4 of 8 (lighter), a lift goal part-way', 'plan-programme', '/myhub/training'),
  member('training-progress', 'Training and trainer', 'Progress page', 'This month against last, personal bests, a line per lift, the body map', 'plan-programme', '/myhub/training/progress'),
  member('training-running', 'Training and trainer', 'Running goal', 'Week 6 of 14 to a half marathon in 1:55, runs around three gym days', 'plan-running', '/myhub/training'),
  member('training-running-on', 'Training and trainer', 'Running without a race', 'Three runs a week to run quicker and further, rolling on', 'plan-running-on', '/myhub/training'),
  member('training-running-progress', 'Training and trainer', 'Running progress', 'Kilometres a week against the plan, and the marks on the way', 'plan-running', '/myhub/training/progress'),
  member('trainer-waiting', 'Training and trainer', 'Plan feedback waiting', 'Said a lift is too hard; a change is suggested for the founders to approve', 'trainer-waiting', '/myhub/trainer'),
  member('trainer-approved', 'Training and trainer', 'Plan feedback approved', 'The founders approved the easier version: “Updated by” on the plan, and the note in their trainer page', 'trainer-approved', '/myhub/training'),
  member('trainer-approved-thread', 'Training and trainer', 'Plan feedback approved · the conversation', 'What they said, and the change with the trainer’s note', 'trainer-approved', '/myhub/trainer'),
  member('trainer-answered', 'Training and trainer', 'An earlier question, answered', 'Questions have closed; one asked before then stays to read, with its answer and video', 'trainer-answered', '/myhub/trainer'),
  member('trainer-video', 'Training and trainer', 'A video note', 'Video on: the trainer’s note on an earlier question, rated helpful and shared', 'trainer-video', '/myhub/trainer'),
  member('trainer-about', 'Training and trainer', 'About the trainer', 'Photo, qualifications, reply time and intro video', 'trainer-answered', '/myhub/trainer/about'),

  { id: 'shop-front', group: 'Shop', label: 'Shop front with the hub card', note: 'The shop, with the hub on sale', kind: 'link', href: '/' },
  { id: 'shop-join-out', group: 'Shop', label: 'Hub join page · signed out', note: 'What the hub is, free with any order, then on its own', kind: 'link', href: '/shop/hub' },
  member('shop-join-in', 'Shop', 'Hub join page · signed in', 'Ready to join, as a sample member', 'none', '/shop/hub'),
  member('shop-deal', 'Shop', 'Basket with a member price', 'Member prices open, ready to add', 'deals-open', '/myhub/stack#deals'),

  { id: 'emails', group: 'Emails', label: 'Every email', note: 'Drawn with sample data, never sent. Those switched off for now say so', kind: 'page', href: '/founderhub/settings/test-views/emails' },
  { id: 'fh-trainer', group: 'Founders Hub', label: 'Trainer inbox with sample members', note: 'Sample plan feedback to decide and plans to check, in place of real ones', kind: 'page', href: '/founderhub/trainer?samples=1' },
]

export function testViewById(id: string): TestViewDef | null {
  return TEST_VIEWS.find((v) => v.id === id) ?? null
}

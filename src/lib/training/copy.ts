/**
 * Every word of the training plan outside the exercise library: scripted, one
 * file, in the review pack (`trainingCopyRows`).
 *
 * The readiness check is the standard pre-activity questions (after PAR-Q+),
 * in plain words, as one list. Its answers are never sent or stored: only that
 * it was done, when, and which wording (`HEALTH_WORDING`). The safety lines go on every session. Nothing here says what training
 * does for anyone's health, and nothing prescribes rehab.
 */
import type { ActivityKind, Area, Equipment, Experience, Focus, GoalPick, Intensity, Minutes, Muscle, Split, Template } from './types'

/** Which wording of the health line and questions a member was shown, kept with when. Change it whenever either changes. */
export const HEALTH_WORDING = '2026-12'

export const TRAINING_COPY = {
  eyebrow: 'Your training plan',
  title: 'This week',

  /* ── Getting in ── */
  signInTitle: 'Your training plan',
  signInBody: 'Sign in with the email you ordered with to open your plan.',
  noAccessTitle: 'Comes with your box',
  noAccessBody: 'A weekly training plan, built for you and yours to change, comes with any order. It stays open for 90 days after each order, and for as long as you’re on a monthly plan.',
  noAccessCta: 'Find your box',
  offTitle: 'Coming soon',
  offBody: 'Your training plan is nearly ready. We’ll let you know when it opens.',
  backToHub: 'Back to your hub',
  openUntil: (date: string) => `Open until ${date}. Order again and your 90 days start again.`,
  openMonthly: 'Open for as long as you’re on your monthly plan.',

  /* ── Before the first plan: the health line, and the questions ── */
  healthLine: 'Train at your own level. If you have a health condition or an injury, or you’re pregnant, check with your GP or physio before you start.',
  readyTitle: 'Before you start',
  readyBody: 'Do any of these apply to you?',
  readyPrivacy: 'Your answer stays on this screen. We only keep that you’ve done this, and when.',
  readyQuestions: [
    'A doctor has said I have a heart condition or high blood pressure',
    'I get pain in my chest at rest, in everyday life, or when I’m active',
    'In the last 12 months I’ve lost my balance because of dizziness, or lost consciousness',
    'I’ve been diagnosed with another long-term medical condition',
    'I take prescribed medicine for a long-term medical condition',
    'I have, or have had in the last 12 months, a bone, joint or muscle problem that being more active could make worse',
    'A doctor has said I should only be active under medical supervision',
  ],
  readyNone: 'None of these apply',
  readySome: 'One of these applies',
  gpTitle: 'Talk to your GP first',
  gpBody: 'Check with your GP, or another qualified professional, before you start a new training plan. Your box and the rest of your hub carry on as normal.',
  gpCleared: 'My GP has said I can start',
  gpNothingSaved: 'Nothing you answered here has been saved. Your week will be waiting.',

  /* ── Setup: four short screens ── */
  setupProgress: 'Setting up your training',
  setupStep: (n: number, of: number) => `Step ${n} of ${of}`,
  back: 'Back',
  next: 'Next',
  later: 'Do this later',
  goalsTitle: 'What are you after?',
  goalsBody: 'Pick as many as you like. Your first pick leads, the rest fit round it.',
  goalsHead: 'Your goals',

  /* ── Theirs to change ── */
  minutesVary: (usual: number) => `${usual} min, different on some days`,
  emptySession: 'Nothing in it yet',
  add: 'Add',
  addTitle: 'What are you adding?',
  addGym: 'A gym session',
  addGymLine: 'Built for you, or empty for your own exercises',
  addActivityRow: 'An activity',
  addActivityLine: 'Padel, a class, a walk: anything, any length',
  addWhichDay: 'Which day?',
  addShape: 'What kind?',
  addOwnSession: 'My own, empty',
  addOwnName: 'What do you call it?',
  addOwnNameHint: '“Heavy day”, “Arms”: whatever you’d say',
  addToDay: (day: string) => `Add to ${day}`,
  addActivityWhat: 'What are you doing?',
  otherName: 'What is it?',
  otherNameHint: '“Padel”, “Climbing”, “Gardening”',
  minutesOther: 'Another length',
  minutesOtherLabel: 'Minutes a session',
  minutesOnDays: 'Different on some days',
  minutesOnDay: (day: string) => `${day}, minutes`,
  minutesBad: 'From 10 to 180 minutes.',
  activityMinutesBad: 'From 5 to 600 minutes.',
  twoToday: 'That makes two gym sessions on one day. That’s fine; leave some hours between them if you can.',
  dayFull: 'There are two gym sessions that day already.',
  drag: (what: string) => `Move ${what}`,
  dragHint: 'Drag, or press the up and down arrows.',
  movedTo: (what: string, day: string) => `${what} moved to ${day}`,
  justThisWeek: 'Just this week',
  everyWeek: 'Every week',
  everyWeekSet: (day: string) => `It’s on ${day} every week now.`,
  undo: 'Undo',
  ok: 'OK',
  tradePlaces: 'Swap the two instead',
  editSession: 'Edit',
  editDone: 'Done',
  emptySessionBody: 'Nothing in it yet. Add what you do: from the library, or typed yourself.',
  swapTitle: (name: string) => `Swap ${name}`,
  swapOne: (name: string) => `Swap ${name}`,
  swapAnything: 'Swap for something else',
  addExercise: 'Add an exercise',
  addExerciseSearch: 'Search, or type your own',
  addExerciseMine: 'Yours',
  addExerciseSame: 'The same movement',
  addExerciseRest: 'Everything else',
  addExerciseAll: 'The library',
  addExerciseNone: 'Nothing in the library by that name.',
  addExerciseOwn: (name: string) => `Add “${name}” as your own`,
  ownUnit: 'Count it in',
  ownReps: 'Reps',
  ownSeconds: 'Seconds',
  needsKit: (kit: string) => `Needs: ${kit}`,
  loadsArea: (areas: string) => `Loads your ${areas}`,
  removeExercise: (name: string) => `Take out ${name}`,
  doseOpen: (name: string) => `Sets, reps and rest for ${name}`,
  doseSets: 'Sets',
  doseLow: 'Reps from',
  doseHigh: 'Reps to',
  doseLowSeconds: 'Seconds from',
  doseHighSeconds: 'Seconds to',
  doseBad: '1 to 8 sets, 1 to 120 reps or seconds, and up to 600 seconds of rest.',
  moveUp: 'Move up',
  moveDown: 'Move down',
  removedExercise: (name: string) => `${name} is out of this session.`,
  doseRest: 'Rest, seconds',
  doseSave: 'Save',
  ownExerciseLine: 'You added this one. Your sets are kept the same way.',
  goalsChange: 'Add or change a goal',
  goalsChangeLine: 'In your order, plus anything you’d like to aim for',
  goalsSheetBody: 'Your first leads your plan, the rest fit round it.',
  goalsAim: 'Something to aim for',
  goalsRunNext: 'Next: how you’d like to run.',
  goalsRunOut: 'Your runs come out of the week. The ones you’ve logged are kept.',
  goalsNone: 'Not sure, build me something balanced',
  goalOther: 'What else?',
  goalOtherHint: 'A few words is plenty.',
  weekTitle: 'Your days',
  weekBody: 'We’ll fit the week round them.',
  daysRunning: (days: string) => `You run on ${days}.`,
  activitiesSummary: 'Classes, walks and sport you already do',
  planBody: 'Tap anything to change it, now or later.',
  planCta: 'That’s my plan',
  yourWeek: 'Here’s your week',
  editMove: 'Which day?',
  editOut: 'Take it out',
  editRun: 'Change how you run',
  editDays: 'Change your days, time or kit',
  editSuggested: 'A suggestion for a day off. Do it or don’t.',
  plusMobility: (m: number) => `, plus ${m} of mobility`,
  mobilityAfter: 'Then ten minutes of mobility',
  needEquipment: 'what kit you have',
  needExperience: 'how much you’ve trained',
  needMore: (what: readonly string[]) => `Still to choose: ${what.join(' and ')}.`,
  beforeYouStarted: 'From next week',
  daysLabel: 'Training days',
  daysHint: 'The days you can train.',
  minutesLabel: 'Time per session',
  minutesOption: (m: Minutes) => `${m} min`,
  goalsLabel: 'What you’re after',
  splitLabel: 'How to split the week',
  equipmentLabel: 'What you train with',
  experienceLabel: 'Your experience',
  avoidLabel: 'Anything to work around?',
  avoidHint: 'We’ll leave out exercises that load it. This isn’t rehab: for that, see a physio.',
  activitiesLabel: 'Classes, walks, runs and sport',
  activitiesHint: 'Add what you already do, on its day. We’ll plan around it.',
  addActivity: 'Add',
  activityDay: 'Day',
  activityKind: 'Activity',
  activityMinutes: 'Minutes',
  removeActivity: (name: string, day: string) => `Remove ${name} on ${day}`,
  needOne: 'Pick at least one training day or add an activity.',

  /* ── The week ── */
  progressLabel: 'This week',
  progress: (done: number, planned: number) => `${done} of ${planned} done this week`,
  today: 'Today',
  rest: 'Rest',
  restBody: 'Rest',
  aboutMinutes: (m: number) => `About ${m} min`,
  exercisesCount: (n: number) => `${n} exercise${n === 1 ? '' : 's'}`,
  suggested: 'Suggested',
  builtWithAi: 'Built by Amp from your answers',
  builtWithRules: 'Built from your answers',
  lastWeek: (done: number, planned: number) => `Last week: ${done} of ${planned} done.`,
  open: 'Open',
  markDone: 'Mark as done',
  markNotDone: 'Not done yet',
  doneBadge: 'Done',

  /* ── A session ── */
  warmupTitle: 'Warm up',
  warmupBody: 'Five minutes, easy.',
  mainTitle: 'The session',
  setsReps: (sets: number, low: number, high: number) => `${sets} × ${low === high ? low : `${low}–${high}`}`,
  setsSeconds: (sets: number, low: number, high: number) => `${sets} × ${low === high ? low : `${low}–${high}`} s`,
  rest_: (sec: number) => (sec >= 60 ? `Rest ${Math.round((sec / 60) * 2) / 2} min` : `Rest ${sec} s`),
  setTicks: (done: number, sets: number) => `${done} of ${sets} sets`,
  tickSet: (n: number, name: string) => `Tick set ${n} of ${name}`,
  moveTo: 'Move to',
  moveLabel: (name: string) => `Move ${name} to another day`,
  rebuildDay: 'New exercises',
  rebuildingDay: 'Building…',
  removeSession: 'Remove',
  progressionTip: 'When the top of the range feels easy for every set, add a little weight or a rep next time.',

  /* ── Logging and the next step ── */
  logKg: 'kg',
  logReps: 'Reps',
  logSeconds: 'Seconds',
  logSave: 'Save',
  logSaved: 'Saved',
  logLabel: (name: string) => `What you did on ${name}: your best set`,
  lastTime: (weightKg: number | null, reps: number | null, seconds: boolean) =>
    `Last time: ${[weightKg ? `${weightKg} kg` : null, reps ? (seconds ? `${reps} s` : `${reps} reps`) : null].filter(Boolean).join(' × ')}`,
  todayLogged: (weightKg: number | null, reps: number | null, seconds: boolean) =>
    `Today: ${[weightKg ? `${weightKg} kg` : null, reps ? (seconds ? `${reps} s` : `${reps} reps`) : null].filter(Boolean).join(' × ')}`,
  nextWeight: (kg: number) => `Next time, try ${kg} kg`,
  nextReps: (reps: number) => `Next time, try ${reps} reps`,
  nextSeconds: (s: number) => `Next time, try ${s} s`,
  nextHarder: (name: string) => `Ready for the harder version: ${name}`,
  nextSame: 'Next time, aim for the top of the range',

  /* ── Rest timer ── */
  restFor: (clock: string) => `Rest ${clock}`,
  restSkip: 'Skip rest',
  restDone: 'Rest done. Next set when you’re ready.',

  /* ── Today, and the calendar ── */
  todayTitle: 'Today',
  nextTitle: (day: string) => `Next: ${day}`,
  start: 'Start',
  allDone: 'Everything’s done this week. Nice work.',
  /** No sessions left this week, with some not done. */
  weekLeft: 'No more sessions planned this week. Catch up on one you missed, or start fresh on Monday.',
  calendar: 'Add my week to my calendar',
  calendarNote: 'Your sessions as calendar events at your usual time. Download it again after you change your plan.',
  calendarEvent: (name: string, minutes: number) => `Training: ${name} (${minutes} min)`,
  calendarBody: 'Open your plan for the exercises, sets and how to do each one.',

  /* ── An exercise ── */
  how: 'How to do it',
  cues: 'Think about',
  mistakes: 'Common mistakes',
  tips: 'Tips',
  works: 'Works',
  kit: 'You’ll need',
  easier: 'Easier version',
  harder: 'Harder version',
  alternatives: 'Swap for',
  swap: 'Swap',
  swapTo: (name: string) => `Swap to ${name}`,
  noAlternatives: 'Nothing else suits your setup for this one.',
  tutorial: 'Watch the tutorial',
  pace: 'How to pace it',
  activityLoads: (areas: string) => `You chose this one, so it stays. It loads your ${areas}, which you’re working around.`,

  /* ── Changing it ── */
  changeTitle: 'Change your plan',
  changeBody: 'Each change re-plans only what it touches.',
  changeCta: 'Change your plan',
  startShort: 'Start',
  planTitle: 'Your plan',
  progressRow: 'Progress',
  progressRowLine: 'Your lifts, your runs and your weeks',
  jackRow: (name: string) => `Talk to ${name}`,
  calendarRow: 'In your calendar',
  save: 'Save changes',
  saving: 'Saving…',
  rebuildWeek: 'Rebuild the whole week',
  rebuildWeekBody: 'Fresh exercises for every session, from the same setup.',
  startAgain: 'Start setup again',
  saved: 'Saved.',
  error: 'That didn’t save. Try again in a moment.',

  /* ── Safety: on every session ── */
  notMedical: 'General fitness guidance, not medical advice. Stop if anything hurts, and see a professional if it keeps hurting.',
  workingAround: (areas: string) => `Working around your ${areas}: exercises that load it are left out. For rehab, see a physio.`,

  /* ── Elsewhere ── */
  hubCardTitle: 'Your training plan',
  hubCardNew: 'A week of training built from your answers, and yours to change.',
  hubCardStart: 'Build my plan',
  hubCardWeek: (done: number, planned: number) => `${done} of ${planned} sessions done this week`,
  hubCardNext: (name: string, day: string) => `Next: ${name}, ${day}`,
  hubCardOpen: 'Open my plan',
  guideLink: 'Your training plan, in your hub',
} as const

/** What they're after, in their order (`./goal-picks`). */
export const GOAL_COPY: Record<GoalPick, string> = {
  stronger: 'Get stronger',
  muscle: 'Build muscle',
  run: 'Run more',
  fitter: 'Get fitter',
  lean: 'Get lean',
  move: 'Move better',
  sport: 'Train for a sport or event',
  other: 'Something else',
}
export const BALANCED = 'A balanced week'

export const FOCUS_COPY: Record<Focus, { label: string; sub: string }> = {
  strength: { label: 'Strength', sub: 'Heavier, fewer reps' },
  muscle: { label: 'Muscle', sub: 'Build size' },
  fitness: { label: 'Fitness', sub: 'Circuits and pace' },
  endurance: { label: 'Endurance', sub: 'Keep going for longer' },
  mobility: { label: 'Mobility', sub: 'Stretch and move' },
  allround: { label: 'All-round', sub: 'A bit of everything' },
}

export const SPLIT_COPY: Record<Split, { label: string; sub: string }> = {
  auto: { label: 'Best for my days', sub: 'We choose' },
  full: { label: 'Full body', sub: 'Everything, each session' },
  'upper-lower': { label: 'Upper and lower', sub: 'Alternate days' },
  ppl: { label: 'Push, pull, legs', sub: 'Best on 3 or 6 days' },
  'body-part': { label: 'A body part a day', sub: 'Best on 4 or more' },
}

export const EQUIPMENT_COPY: Record<Equipment, { label: string; sub: string }> = {
  gym: { label: 'A gym', sub: 'Machines and free weights' },
  home: { label: 'Home weights', sub: 'Dumbbells and a band' },
  bodyweight: { label: 'No kit', sub: 'Bodyweight only' },
}

export const EXPERIENCE_COPY: Record<Experience, { label: string; sub: string }> = {
  new: { label: 'New to it', sub: 'Or back after a break' },
  some: { label: 'Some experience', sub: 'I know the basics' },
  experienced: { label: 'Experienced', sub: 'Years of training' },
}

/** Their kit and experience in the plan's one line: "Gym, some experience". */
export const KIT_SHORT: Record<Equipment, string> = { gym: 'Gym', home: 'Home weights', bodyweight: 'No kit' }

/** How much of each warm-up move, and nothing about what it does for them. */
export const WARMUP_DOSE: Record<string, string> = {
  'arm-circles': '10 each way',
  'thread-the-needle': '6 each side',
  'cat-cow': '8, slowly',
  'worlds-greatest-stretch': '5 each side',
  'leg-swings': '10 each leg',
}

export const AREA_COPY: Record<Area, string> = {
  knees: 'knees',
  'lower-back': 'lower back',
  shoulders: 'shoulders',
  wrists: 'wrists',
  hips: 'hips',
  ankles: 'ankles',
  neck: 'neck',
}

export const TEMPLATE_COPY: Record<Template, string> = {
  'full-a': 'Full body A',
  'full-b': 'Full body B',
  'full-c': 'Full body C',
  upper: 'Upper body',
  lower: 'Lower body',
  push: 'Push',
  pull: 'Pull',
  legs: 'Legs',
  'chest-tris': 'Chest and triceps',
  'back-bis': 'Back and biceps',
  'shoulders-arms': 'Shoulders and arms',
  conditioning: 'Conditioning circuit',
  mobility: 'Mobility',
}

export const MUSCLE_COPY: Record<Muscle, string> = {
  chest: 'Chest',
  back: 'Back',
  shoulders: 'Shoulders',
  biceps: 'Biceps',
  triceps: 'Triceps',
  forearms: 'Forearms',
  core: 'Core',
  glutes: 'Glutes',
  quads: 'Quads',
  hamstrings: 'Hamstrings',
  calves: 'Calves',
  hips: 'Hips',
  'full-body': 'Full body',
}

export const INTENSITY_COPY: Record<Intensity, string> = { easy: 'Easy', steady: 'Steady', hard: 'Hard' }

export const ACTIVITY_LABEL: Record<ActivityKind, string> = {
  walk: 'Walk',
  jog: 'Jog',
  run: 'Run',
  ride: 'Ride',
  swim: 'Swim',
  spin: 'Spin class',
  hiit: 'HIIT class',
  yoga: 'Yoga',
  pilates: 'Pilates',
  boxing: 'Boxing',
  sport: 'Sport',
  other: 'Something else',
}

export const WEEKDAY_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const
export const WEEKDAY_LONG = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'] as const

/** "knees and lower back". */
export function areasPhrase(areas: readonly Area[]): string {
  const words = areas.map((a) => AREA_COPY[a])
  if (words.length <= 1) return words.join('')
  return `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`
}

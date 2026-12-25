/**
 * Every word of the running plan: the goal, the weeks, each kind of run and
 * how it should feel, logging, and race day. Scripted, one file, in the review
 * pack (`runCopyRows`).
 *
 * How to run and when, never what running does for anyone's health. A lighter
 * week, a shorter run and a race that's too close are said plainly, as normal:
 * no countdown, no streak and nothing to catch up.
 */
import type { Area, RunAim, RunBase, RunDistance, RunEffort, RunKind, Weekday } from './types'
import type { RunWeekKind } from './run'
import { WEEKDAY_LONG, WEEKDAY_SHORT, areasPhrase } from './copy'

export const DISTANCE_COPY: Record<RunDistance, { label: string; name: string; a: string }> = {
  '5k': { label: '5K', name: '5K', a: 'a 5K' },
  '10k': { label: '10K', name: '10K', a: 'a 10K' },
  half: { label: 'Half marathon', name: 'Half marathon', a: 'a half marathon' },
  marathon: { label: 'Marathon', name: 'Marathon', a: 'a marathon' },
}

/** The five ways to run: four that roll on, and an event. */
export const AIM_COPY: Record<RunAim | 'event', { label: string; sub: string }> = {
  steady: { label: 'Just keep it going', sub: 'A steady habit, no targets' },
  quicker: { label: 'Get quicker', sub: 'One faster run a week' },
  further: { label: 'Go further', sub: 'One longer run, growing in small steps' },
  both: { label: 'Quicker and further', sub: 'One faster run, one longer one' },
  event: { label: 'Train for an event', sub: '5K to marathon, with or without a date' },
}

export const BASE_COPY: Record<RunBase, { label: string; sub: string }> = {
  none: { label: 'Not running yet', sub: 'We start with running and walking' },
  '3k': { label: '2 to 4 km', sub: 'Up to about 25 minutes' },
  '5k': { label: '5 km', sub: 'About half an hour or more' },
  '10k': { label: '10 km', sub: 'An hour or so' },
  '15k': { label: '15 km or more', sub: 'Long runs already' },
}

export const RUN_KIND_COPY: Record<RunKind, { title: string; line: string; tips: string[] }> = {
  easy: {
    title: 'Easy run',
    line: 'Slow enough to hold a conversation, all the way.',
    tips: ['Slower than you think: easy should feel easy.', 'Walk for a minute whenever you need to.'],
  },
  long: {
    title: 'Long run',
    line: 'The furthest run of the week, at a pace where you can talk.',
    tips: ['Start slower than feels natural and stay there.', 'Pick a route with a shorter way home, in case you want it.'],
  },
  steady: {
    title: 'Steady run',
    line: 'A notch above easy: short sentences, not a full chat.',
    tips: ['Keep the effort even, up hills and down.', 'If it turns into hard work, ease back.'],
  },
  tempo: {
    title: 'Tempo run',
    line: 'Comfortably hard in the middle: a few words at a time.',
    tips: ['Start the quicker part a little slower than you think.', 'The last piece should feel the same as the first.'],
  },
  intervals: {
    title: 'Intervals',
    line: 'Short, quick pieces with an easy jog between them.',
    tips: ['Run every one at the same pace, the first included.', 'Walk the recoveries if you need to.'],
  },
  hills: {
    title: 'Hills',
    line: 'Short, strong runs uphill, walking back down each time.',
    tips: ['Pick a slope you can run up without it stopping you.', 'Short steps, eyes up, drive your arms.'],
  },
  'goal-pace': {
    title: 'Goal pace run',
    line: 'Time at the pace you’d like on the day, so it feels familiar.',
    tips: ['Hold the pace; don’t beat it.', 'A flat route makes it easier to judge.'],
  },
  'run-walk': {
    title: 'Run and walk',
    line: 'Run, walk, and repeat. The walks are part of the plan.',
    tips: ['Run slowly enough to talk.', 'Repeat a week as often as you like before moving on.'],
  },
  race: {
    title: 'Race day',
    line: 'Start easy, settle into your pace, and enjoy it.',
    tips: ['Nothing new today: shoes, kit and breakfast you’ve already run with.', 'The first few minutes should feel too slow.'],
  },
}

export const EFFORT_COPY: Record<RunEffort, string> = {
  walk: 'walk',
  easy: 'easy',
  steady: 'steady',
  tempo: 'comfortably hard',
  fast: 'quick',
  goal: 'goal pace',
  hill: 'uphill, strong',
}

export const RUN_WEEK_COPY: Record<RunWeekKind, { label: string; line: string }> = {
  'run-walk': { label: 'Run and walk', line: 'Running and walking, with a little more running each week.' },
  build: { label: 'Build', line: 'The long run goes up in small steps. Everything else stays easy or short.' },
  lighter: { label: 'Lighter week', line: 'Shorter and easier all week. The build picks up again next week.' },
  taper: { label: 'Easing down', line: 'Less running from here to the day, with a little pace kept in.' },
  race: { label: 'Race week', line: 'Two short, easy runs, then the day itself. Gym sessions are lighter this week, and left out the day before.' },
}

export const RUN_COPY = {
  /* ── Setting a goal ── */
  title: 'Running',
  cardLine: 'A steady habit, a bit quicker, a bit further, or an event.',
  setCta: 'Add running',
  setupHint: 'We’ll plan your runs around your training days.',
  setupNone: 'Not now',
  sheetTitle: 'Your running',
  sheetBody: 'Fitted around the rest of your week.',
  howLabel: 'How do you want to run?',
  distanceLabel: 'Which event?',
  topLabel: 'Longest run to work up to',
  topHint: 'It grows a kilometre or two at a time, then stays there.',
  upTo: (name: string, km: string) => `${name}, up to ${km}`,
  baseLabel: 'How far can you run now, without stopping?',
  aimLabel: 'What would you like from it?',
  aimFinish: 'To finish it',
  aimFinishSub: 'By feel, no clock',
  aimTime: 'A time',
  aimTimeSub: 'Your target sets the pace',
  targetLabel: 'The time you’d like',
  hours: 'Hours',
  minutes: 'Minutes',
  seconds: 'Seconds',
  dateLabel: 'Race day',
  dateHint: 'Optional. With a date, the weeks are planned back from it.',
  dateClear: 'No date yet',
  countLabel: 'Runs a week',
  moreLabel: 'Pick the days, or add a recent time',
  daysLabel: 'Which days',
  daysHint: (gym: string | null) => (gym ? `You’re in the gym on ${gym}.` : 'Any days that suit you.'),
  daysCount: (n: number) => `Pick ${n} days.`,
  longLabel: 'Long run on',
  recentLabel: 'A recent time',
  recentHint: 'Optional. It sets your paces. Without one, you run by feel.',
  recentNone: 'I don’t have one',
  noRestDay: 'That’s something on every day of the week. Most weeks work better with a day off: try a run on a gym day instead.',
  easyOnly: (areas: Area[]) => `You’re working around your ${areasPhrase(areas)}, so every run is an easy one: no hills or fast running. Running loads them, so stop if anything hurts. For rehab, see a physio.`,
  /** Under the bars, for running that rolls on. */
  rolls: (starts: string) => `Starts ${starts}. Every fourth week is lighter, and it rolls on until you change it.`,
  rollsOn: 'Every fourth week is lighter, and it rolls on until you change it.',
  startsToday: 'today',
  startsTomorrow: 'tomorrow',
  starts: (day: string) => `Starts ${day}.`,
  usualLength: (weeks: number, name: string) => `With no date, that’s ${weeks} weeks to your ${name}.`,
  carriesOn: (n: number, of: number) => `You carry on from week ${n} of ${of}.`,
  lengthTo: (weeks: number, date: string) => `That’s ${weeks} weeks to ${date}.`,
  longestAt: (km: string, date: string) => `Your longest run is ${km}, in the week of ${date}.`,
  predicted: (time: string, name: string) => `Your recent time points to about ${time} for a ${name}.`,
  targetAhead: 'Your target is a good way ahead of that. It may take more than one plan to get there, so go by how the runs feel.',
  problem: {
    'too-soon': (weeks: number, name: string, date: string) => `From where you are now, a ${name} needs at least ${weeks} weeks to build up to safely. The soonest race day we can plan for is ${date}.`,
    'too-far': 'That’s more than a year away. Leave the date out for now and add it nearer the time.',
    time: 'Check the time: it’s outside what we can plan for.',
    recent: 'Check your recent time: it’s outside what we can plan for.',
    days: 'Check your running days.',
  },
  missing: {
    base: 'Choose how far you can run now.',
    time: 'Add the time you’d like, or choose to finish it.',
    recent: 'Add your recent time, or choose that you don’t have one.',
  },
  suggestShorter: (a: string) => `There’s time for ${a} by then.`,
  build: 'Plan my runs',
  save: 'Save my running',
  checked: (name: string) => `${name} checks every new plan.`,
  replaces: 'Any runs and jogs you’d added become part of this plan.',

  /* ── The plan ── */
  goalLine: (name: string, time: string | null) => (time ? `${name} in ${time}` : name),
  weekOf: (n: number, of: number) => `Week ${n} of ${of}`,
  startsOn: (date: string) => `Your first run week starts on ${date}.`,
  onDay: (date: string) => `Race day: ${date}`,
  onDayNoRace: (date: string, name: string) => `Your ${name}: ${date}`,
  thisWeek: (runs: number, km: string) => `${runs} run${runs === 1 ? '' : 's'} this week, ${km} in all.`,
  see: 'See every week',
  seeAhead: 'See the weeks ahead',
  change: 'Change my running',
  stop: 'Stop the running plan',
  stopTitle: 'Stop your running plan?',
  stopBody: 'Your runs come out of the week and everything else stays. The runs you’ve logged are kept.',
  stopConfirm: 'Stop it',
  stopKeep: 'Keep it',
  firstFaster: (weeks: number) => (weeks === 1 ? 'Your first faster run is next week.' : `Your first faster run is in ${weeks} weeks. It’s all easy until then.`),
  weekRow: (n: number, date: string) => `Week ${n}, from ${date}`,
  weekKm: (km: string) => `${km} in all`,
  aheadRun: (day: string, title: string, km: string) => `${day}: ${title}, ${km}`,
  finishedTitle: (name: string) => `${name} done`,
  finishedOn: (date: string, time: string | null) => (time ? `You ran it on ${date} in ${time}.` : `You ran it on ${date}.`),
  finishedUnlogged: 'Your running plan has finished. If you ran it, well done.',
  again: 'Carry on running',
  close: 'Close it',

  /* ── Paces ── */
  pacesTitle: 'Your paces',
  pacesFrom: { recent: 'From your recent time.', target: 'From your target. If they feel too hard, go by feel.', none: 'By feel. Add a recent time and we’ll give you paces.' },
  pace: { easy: 'Easy and long runs', steady: 'Steady', tempo: 'Tempo', fast: 'Intervals', goal: 'Goal pace' },
  perKm: (pace: string) => `${pace} a km`,

  /* ── A run ── */
  eased: 'Shorter than planned, to pick up from the long runs you’ve done lately.',
  warmup: 'Warm up',
  main: 'The run',
  cooldown: 'Cool down',
  gymToday: 'You’ve got a gym session today too. Leave a few hours between them if you can, or run easy straight after.',
  overNinety: 'This one’s over 90 minutes. Take a drink, and practise with whatever you’ll eat and drink on the day.',
  easierOn: 'Make it an easier one today',
  easierLine: 'Shorter, and easy all the way.',
  easierOff: 'Back to the full run',
  easierBadge: 'Easier version',

  /* ── After a run ── */
  logTitle: 'How far did you go?',
  logLine: 'We’ve put in the plan’s distance. Change it if yours was different, and add your time if you like.',
  logKm: 'Distance (km)',
  logTime: 'Your time (optional)',
  logTimeHint: 'Like 28:30 or 1:05:00',
  logTimeBad: 'Write it like 28:30 or 1:05:00.',
  logSave: 'Save my run',
  logged: (km: string, time: string | null, pace: string | null) => `You ran ${[km, time ? `in ${time}` : null, pace ? `(${pace} a km)` : null].filter(Boolean).join(' ')}.`,

  /* ── A run of their own ── */
  ownCta: 'Add a run you did',
  ownTitle: 'Add a run',
  ownBody: 'Any run counts, on the plan or not.',
  ownWhen: 'When',
  ownBad: 'Add how far you went.',

  /* ── What's getting better ── */
  nowMonth: 'Runs this month',
  nowLongest: 'Longest run',
  nowTimed: (km: number) => `Your ${km} km`,
  nowTimedNone: 'Time yourself over 3 or 5 km on an easy week, and it shows here.',
  nowTimedWas: (time: string) => `Was ${time}`,
  nowNone: 'Not yet',

  /* ── Progress ── */
  progressTitle: 'Your running',
  progressMonth: 'This month',
  progressLongest: 'Furthest run',
  progressRuns: (n: number) => `${n} run${n === 1 ? '' : 's'}`,
  progressChart: 'Kilometres a week',
  progressPlanned: 'Planned',
  progressDone: 'Run',
  chartRow: (done: string, planned: string) => `${done} run, ${planned} planned`,
  progressEmpty: 'Tick off a run and your kilometres show here.',
  milestonesTitle: 'On the way',
  milestoneFirst: 'First run of the plan',
  milestoneKm: (km: number) => `First ${km} km run`,

  /* ── The calendar and emails ── */
  calendarRace: (name: string) => `Race day: ${name}`,
  calendarOwn: (name: string) => `Your ${name}`,

  /* ── "What's changed" ── */
  changedSet: (what: string) => `Added running: ${what}`,
  changedEdit: (what: string) => `Changed your running: ${what}`,
  changedStop: 'Stopped the running plan',
} as const

/** "Tuesday, Thursday and Sunday". */
export function daysPhrase(days: readonly Weekday[], short = false): string {
  const names = days.map((d) => (short ? WEEKDAY_SHORT : WEEKDAY_LONG)[d])
  if (short || names.length <= 1) return names.join(', ')
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
}

import { addActivity, changePrefs, moveSession, newPlan, rebuildWeek, removeSession, rollWeek, setDone, setLighter, setRun, setRunResult, setWeekMode } from '../edit'
import {
  addDays,
  addOwnRun,
  BASE_KM,
  DISTANCE_KM,
  equivalentSec,
  gymDays,
  isRun,
  MAX_WEEKS,
  minWeeks,
  newRunPlan,
  normaliseRun,
  predictedSec,
  raceDayOf,
  runMilestones,
  runMinutes,
  runPaces,
  runProblem,
  runsForWeek,
  RUNS_PER_WEEK,
  runStatus,
  runTotals,
  runWeekOn,
  runWeeks,
  secPerKm,
  soonestRace,
  stepUp,
  suggestRunDays,
  targetIsAhead,
  timedRuns,
  topChoices,
  usualWeeks,
  weekdayOn,
} from '../run'
import { trainingCalendar } from '../calendar'
import { missedSessions } from '../missed'
import { startProgramme } from '../programme'
import { nextSession, progressOf } from '../view'
import { RUN_BASES, RUN_DISTANCES, type RunBase, type RunDistance, type RunSetup, type TrainingPlan, type TrainingPrefs, type Weekday } from '../types'

const MON = new Date('2027-01-04T09:00:00Z')
const day = (n: number) => new Date(MON.getTime() + n * 86_400_000)
const week = (n: number) => day((n - 1) * 7)

const prefs: TrainingPrefs = { days: [0, 2, 4], minutes: 45, focus: 'allround', split: 'auto', equipment: 'gym', experience: 'some', avoid: [], activities: [], trainAt: 1080 }
const setup = (over: Partial<RunSetup> = {}): RunSetup => ({ distance: 'half', targetSec: null, raceOn: null, base: '10k', recent: null, days: [1, 3, 6], longDay: 6, ...over })
const planWith = (over: Partial<RunSetup> = {}, p: Partial<TrainingPrefs> = {}, now = MON): TrainingPlan => setRun(newPlan('u1', { ...prefs, ...p }, now), setup(over), now)
const runsOf = (p: TrainingPlan) => p.sessions.filter(isRun)

describe('the weeks', () => {
  const cases: [RunDistance, RunBase, number][] = RUN_DISTANCES.flatMap((d) =>
    RUN_BASES.flatMap((b) => [minWeeks(d, b), usualWeeks({ distance: d, base: b, targetSec: null }), minWeeks(d, b) + 3, MAX_WEEKS].map((w): [RunDistance, RunBase, number] => [d, b, w])),
  )

  it.each(cases)('%s from %s in %i weeks builds safely', (distance, base, weeks) => {
    for (const targetSec of [null, Math.round(DISTANCE_KM[distance] * 330)]) {
      const run = { ...newRunPlan(setup({ distance, base, targetSec }), '2027-01-04'), weeks }
      const ws = runWeeks(run)
      expect(ws).toHaveLength(weeks)
      expect(ws[weeks - 1].kind).toBe('race')
      const build = ws.filter((w) => w.kind === 'build')
      // Nobody starts further than they can run now, and it only ever grows in small steps.
      if (build.length) expect(build[0].longKm).toBeLessThanOrEqual(Math.max(BASE_KM[base], 5))
      let last = build[0]?.longKm ?? 0
      let since = 0
      for (const w of ws) {
        if (w.kind === 'build') {
          expect(w.longKm).toBeGreaterThanOrEqual(last)
          // Rounding is worth half a kilometre at most either side.
          expect(w.longKm - last).toBeLessThanOrEqual(stepUp(last) + 1)
          last = w.longKm
          since++
          expect(since).toBeLessThanOrEqual(6)
        } else since = 0
        if (w.kind === 'lighter' || w.kind === 'taper') expect(w.longKm).toBeLessThan(last)
      }
      // Far enough to take on the distance, and never the whole of a half or a marathon.
      const peak = Math.max(0, ...ws.map((w) => w.longKm))
      if (base !== 'none' || distance !== '5k') expect(peak).toBeGreaterThanOrEqual({ '5k': 4, '10k': 8, half: 16, marathon: 28 }[distance])
      expect(peak).toBeLessThanOrEqual({ '5k': 9, '10k': 13, half: 20, marathon: 32 }[distance])
    }
  })

  it('starts with running and walking for someone new, and ends it at half an hour', () => {
    const run = newRunPlan(setup({ distance: '5k', base: 'none' }), '2027-01-04')
    expect(run.weeks).toBe(9)
    const first = runsForWeek({ run, prefs }, run.startedOn)[0].workout
    expect(first).toMatchObject({ kind: 'run-walk' })
    expect(first.steps[1]).toMatchObject({ reps: 8, on: { sec: 60 }, off: { effort: 'walk', sec: 90 } })
    const last = runsForWeek({ run, prefs }, addDays(run.startedOn, 7 * 7))[0].workout
    expect(last.steps[1]).toMatchObject({ on: { effort: 'easy', sec: 1800 } })
    expect(last.steps[1].reps).toBeUndefined()
  })

  it('counts back from race day, wherever in the week it is', () => {
    const run = newRunPlan(setup({ raceOn: '2027-04-10' }), '2027-01-04')
    expect(run.weeks).toBe(14)
    expect(raceDayOf(run)).toBe('2027-04-10')
    const last = runsForWeek({ run, prefs }, '2027-04-05')
    expect(last[last.length - 1]).toMatchObject({ day: 5, workout: { kind: 'race', km: 21.1 } })
    // Two short runs, none the day before.
    expect(last.slice(0, -1).map((r) => r.day)).toEqual([1, 3])
    expect(last.slice(0, -1).every((r) => r.workout.km <= 4)).toBe(true)
    expect(runsForWeek({ run, prefs }, '2027-04-12')).toEqual([])
  })
})

describe('what can be planned', () => {
  it('says when a race is too close to build to safely', () => {
    const today = '2027-01-04'
    expect(minWeeks('marathon', 'none')).toBeGreaterThanOrEqual(26)
    expect(runProblem(setup({ distance: 'marathon', base: '3k', raceOn: '2027-04-25' }), today)).toBe('too-soon')
    const soonest = soonestRace(setup({ distance: 'marathon', base: '3k' }), today)
    expect(runProblem(setup({ distance: 'marathon', base: '3k', raceOn: soonest }), today)).toBeNull()
    expect(runProblem(setup({ raceOn: '2020-01-01' }), today)).toBe('too-soon')
    expect(runProblem(setup({ raceOn: '2029-01-01' }), today)).toBe('too-far')
  })

  it('holds runs a week to where they are now, and times to the possible', () => {
    expect(runProblem(setup({ base: 'none', days: [0, 1, 3, 5], longDay: 5 }), '2027-01-04')).toBe('days')
    expect(runProblem(setup({ targetSec: 1800 }), '2027-01-04')).toBe('time')
    expect(runProblem(setup({ recent: { distance: '5k', sec: 300 } }), '2027-01-04')).toBe('recent')
    expect(runProblem(setup({ targetSec: 6600 }), '2027-01-04')).toBeNull()
  })

  it('checks a setup from outside', () => {
    expect(normaliseRun(null)).toBeNull()
    expect(normaliseRun({ distance: '100k', base: '5k', days: [1] })).toBeNull()
    expect(normaliseRun({ distance: '10k', base: '5k', days: [6, 1, 1, 9, 'x'], longDay: 4, targetSec: '3000', raceOn: '2027-02-31', recent: { distance: '5k' } })).toEqual({
      distance: '10k', base: '5k', days: [1, 6], longDay: 6, targetSec: null, raceOn: null, recent: null,
    })
  })

  it('suggests days clear of the gym, with a rest day and the long run at the weekend', () => {
    expect(suggestRunDays([0, 2, 4], 3)).toEqual({ days: [1, 3, 6], longDay: 6 })
    for (const gym of [[], [0, 2], [0, 1, 3, 4], [0, 1, 2, 4, 5]] as Weekday[][]) {
      for (const n of [2, 3, 4]) {
        const s = suggestRunDays(gym, n)
        expect(s.days).toHaveLength(n)
        expect(s.longDay).toBeGreaterThanOrEqual(5)
        expect(new Set([...gym, ...s.days]).size).toBeLessThan(7)
      }
    }
  })
})

describe('paces', () => {
  it('come from a recent time, then a target, then feel', () => {
    const recent = runPaces(setup({ recent: { distance: '10k', sec: 3000 }, targetSec: 6300 }))
    expect(recent).toMatchObject({ from: 'recent', easy: [365, 415], goal: Math.round(6300 / 21.1) })
    expect(recent.fast![1]).toBeLessThan(recent.tempo![0])
    expect(recent.tempo![1]).toBeLessThan(recent.steady![0])
    expect(recent.steady![1]).toBeLessThan(recent.easy![0])
    expect(runPaces(setup({ targetSec: 7200 })).from).toBe('target')
    expect(runPaces(setup())).toEqual({ from: null, easy: null, steady: null, tempo: null, fast: null, goal: null })
  })

  it('says what a recent time points to, and when a target is well ahead of it', () => {
    expect(equivalentSec(1500, '5k', '10k') / 60).toBeCloseTo(52.1, 0)
    expect(predictedSec(setup({ recent: { distance: '10k', sec: 3000 } }))).toBe(6630)
    expect(targetIsAhead(setup({ recent: { distance: '10k', sec: 3000 }, targetSec: 6300 }))).toBe(false)
    expect(targetIsAhead(setup({ recent: { distance: '10k', sec: 3600 }, targetSec: 5700 }))).toBe(true)
  })
})

describe('around everything else they set', () => {
  it('puts the runs on their days, in place of the suggested walk and their own jog', () => {
    const before = newPlan('u1', { ...prefs, activities: [{ day: 5, kind: 'jog', minutes: 25 }, { day: 5, kind: 'yoga', minutes: 60 }] }, MON)
    const plan = setRun(before, setup(), MON)
    expect(runsOf(plan).map((s) => s.day)).toEqual([1, 3, 6])
    expect(plan.sessions.filter((s) => s.type === 'activity' && !isRun(s)).map((s) => (s.type === 'activity' ? s.activity : ''))).toEqual(['yoga'])
    expect(plan.sessions.filter((s) => s.type === 'strength')).toEqual(before.sessions.filter((s) => s.type === 'strength'))
    // Stopping it brings the week's own suggestion back.
    const stopped = setRun(setRun(newPlan('u1', prefs, MON), setup(), MON), null, MON)
    expect(runsOf(stopped)).toEqual([])
    expect(stopped.sessions.some((s) => s.type === 'activity' && s.suggested)).toBe(true)
  })

  it('keeps midweek runs to their time per session', () => {
    for (const minutes of [30, 45, 60] as const) {
      const run = newRunPlan(setup({ distance: '10k', days: [1, 3, 5, 6] }), '2027-01-04')
      for (const w of runWeeks(run)) {
        for (const r of runsForWeek({ run, prefs: { minutes, avoid: [] } }, w.weekOf)) {
          if (r.workout.kind === 'long' || r.workout.kind === 'race') continue
          expect(runMinutes(r.workout, run)).toBeLessThanOrEqual(minutes + 15)
        }
      }
    }
  })

  it('keeps the harder run clear of leg days and the long run', () => {
    const plan = planWith({ days: [1, 3, 4, 6] }, { days: [0, 2], split: 'upper-lower' })
    const legs = [...gymDays(plan.sessions)].filter(([, l]) => l).map(([d]) => d)
    const run = plan.run!
    for (const w of runWeeks(run)) {
      const hard = runsForWeek({ run, prefs, gym: gymDays(plan.sessions) }, w.weekOf).find((r) => ['hills', 'tempo', 'intervals', 'goal-pace'].includes(r.workout.kind))
      if (!hard) continue
      expect(legs).not.toContain(hard.day - 1)
      expect(Math.abs(hard.day - run.longDay)).toBeGreaterThan(1)
    }
  })

  it('is easy running only around knees, ankles or hips', () => {
    const run = newRunPlan(setup(), '2027-01-04')
    const kinds = new Set(runWeeks(run).flatMap((w) => runsForWeek({ run, prefs: { minutes: 45, avoid: ['knees'] } }, w.weekOf).map((r) => r.workout.kind)))
    expect([...kinds].sort()).toEqual(['easy', 'long', 'race'])
    // Changing it on a plan re-plans the runs too.
    const plan = rollWeek(planWith(), week(2))
    expect(runsOf(plan).some((s) => s.intensity !== 'easy')).toBe(true)
    expect(runsOf(changePrefs(plan, { avoid: ['ankles'] }, week(2))).every((s) => s.intensity === 'easy')).toBe(true)
  })

  it('moves with the plan: new week, new runs; ticks and moves are for this week', () => {
    let plan = planWith()
    plan = setDone(plan, 'r-1', true, day(1))
    expect(plan.runLog).toEqual([{ on: '2027-01-05', km: runsOf(plan)[0].run.km, sec: null, kind: 'easy', session: 'r-1' }])
    // Rebuilding the gym week leaves the runs and the tick alone.
    expect(runsOf(rebuildWeek(plan, day(1))).find((s) => s.id === 'r-1')!.done).toBe(true)
    const next = rollWeek(plan, week(2))
    expect(runsOf(next).every((s) => !s.done)).toBe(true)
    expect(runsOf(next).find((s) => s.day === 6)!.run.km).toBe(runWeeks(next.run!)[1].longKm)
    expect(next.runLog).toHaveLength(1)
    // Unticked: out of the log again.
    expect(setDone(plan, 'r-1', false, day(1)).runLog).toEqual([])
  })

  it('moves a run day for good, trading places, and takes one out', () => {
    const plan = planWith()
    expect(moveSession(plan, 'r-6', 5, MON).run).toMatchObject({ days: [1, 3, 5], longDay: 5 })
    expect(moveSession(plan, 'r-6', 3, MON).run).toMatchObject({ days: [1, 3, 6], longDay: 3 })
    const fewer = removeSession(plan, 'r-1', MON)
    expect(fewer.run!.days).toEqual([3, 6])
    // One is the least it works with.
    const one = removeSession(fewer, 'r-3', MON)
    expect(one.run!.days).toEqual([6])
    expect(removeSession(one, 'r-6', MON)).toBe(one)
    expect(RUNS_PER_WEEK['10k'].min).toBe(1)
  })

  it('shortens the runs in a busy week and keeps them while they’re away', () => {
    const plan = rollWeek(planWith(), week(4))
    const long = (p: TrainingPlan) => runsOf(p).find((s) => s.run.kind === 'long')!.run.km
    const busy = setWeekMode(plan, 'busy', week(4))
    expect(long(busy)).toBeLessThan(long(plan))
    expect(runsOf(busy).every((s) => s.intensity === 'easy')).toBe(true)
    expect(long(setWeekMode(busy, null, week(4)))).toBe(long(plan))
    expect(long(setWeekMode(plan, 'away', week(4)))).toBe(long(plan))
  })

  it('has an easier version for today, and back', () => {
    const plan = rollWeek(planWith(), week(4))
    const hard = runsOf(plan).find((s) => s.intensity !== 'easy')!
    const easier = setLighter(plan, hard.id, true, week(4))
    const now = runsOf(easier).find((s) => s.id === hard.id)!
    expect(now.run.kind).toBe('easy')
    expect(now.run.km).toBeLessThan(hard.run.km)
    // A change elsewhere doesn't undo it.
    expect(runsOf(addActivity(easier, { day: 5, kind: 'yoga', minutes: 60 }, week(4))).find((s) => s.id === hard.id)!.run.km).toBe(now.run.km)
    expect(runsOf(setLighter(easier, hard.id, false, week(4))).find((s) => s.id === hard.id)!.run).toEqual(hard.run)
    expect(runsOf(rollWeek(easier, week(5))).every((s) => !s.easier)).toBe(true)
  })

  it('steps back after missed long runs, for someone who ticks their runs', () => {
    let plan = planWith()
    plan = setDone(plan, 'r-6', true, day(6))
    plan = rollWeek(rollWeek(rollWeek(plan, week(2)), week(3)), week(6))
    const long = runsOf(plan).find((s) => s.run.kind === 'long')!.run
    expect(long.eased).toBe(true)
    expect(long.km).toBeLessThan(runWeeks(plan.run!)[5].longKm)
    // Nobody who has never ticked one is held back.
    expect(runsOf(rollWeek(planWith(), week(6))).some((s) => s.run.eased)).toBe(false)
  })

  it('leaves out the days gone when it’s set up part-way through a week, or starts on Monday when none are left', () => {
    const wed = planWith({}, {}, day(2))
    expect(runsOf(wed).map((s) => s.day)).toEqual([3, 6])
    expect(missedSessions(wed, 2, wed.weekOf).filter(isRun)).toEqual([])
    // Friday still has Sunday's run in it.
    expect(runsOf(planWith({}, {}, day(4))).map((s) => s.day)).toEqual([6])
    const fri = planWith({ days: [1, 3], longDay: 3 }, {}, day(4))
    expect(fri.run!.startedOn).toBe('2027-01-11')
    expect(runsOf(fri)).toEqual([])
    expect(runStatus(fri, fri.run!)).toMatchObject({ week: null, startsOn: '2027-01-11', finished: false })
    // The suggested walk stays until it starts.
    expect(fri.sessions.some((s) => s.type === 'activity' && s.suggested)).toBe(true)
    expect(runsOf(rollWeek(fri, week(2)))).toHaveLength(2)
  })
})

describe('race week, and after', () => {
  const race = '2027-04-11'
  const atRace = () => rollWeek(planWith({ raceOn: race, targetSec: 7200, days: [1, 3, 6] }, { days: [0, 2, 5] }), new Date('2027-04-05T09:00:00Z'))

  it('makes the gym lighter and leaves it out the day before', () => {
    const plan = atRace()
    const gym = plan.sessions.filter((s) => s.type === 'strength')
    expect(gym.every((s) => s.type === 'strength' && s.lighter)).toBe(true)
    expect(gym.filter((s) => s.skipped).map((s) => s.day)).toEqual([5])
    expect(progressOf(plan).planned).toBe(plan.sessions.length - 1)
    // The race, not the session left out.
    expect(nextSession(plan, 5)).toMatchObject({ id: 'r-race' })
    // A programme running alongside doesn't undo it.
    const both = rollWeek(startProgramme(planWith({ raceOn: race }, { days: [0, 2, 5] }), 12, '2027-01-11'), new Date('2027-04-05T09:00:00Z'))
    expect(both.sessions.filter((s) => s.type === 'strength').every((s) => s.type === 'strength' && s.lighter)).toBe(true)
  })

  it('is done once the race is, with their time, and the week goes back to normal', () => {
    const plan = setRunResult(atRace(), 'r-race', 21.1, 7012, new Date('2027-04-11T14:00:00Z'))
    expect(plan.run!.done).toEqual({ on: race, sec: 7012 })
    expect(plan.runLog![0]).toMatchObject({ km: 21.1, sec: 7012, kind: 'race' })
    expect(runStatus(plan, plan.run!).finished).toBe(true)
    const after = rollWeek(plan, new Date('2027-04-12T09:00:00Z'))
    expect(runsOf(after)).toEqual([])
    expect(after.sessions.some((s) => s.type === 'activity' && s.suggested)).toBe(true)
    expect(after.sessions.every((s) => s.type !== 'strength' || (!s.lighter && !s.skipped))).toBe(true)
  })

  it('marks the way there from what they ran', () => {
    let plan = planWith({ raceOn: race, base: '5k' })
    plan = setRunResult(plan, 'r-6', 9, 3600, day(6))
    const marks = runMilestones(plan, plan.run!)
    expect(marks[0]).toMatchObject({ kind: 'first', on: '2027-01-10' })
    expect(marks.find((m) => m.km === 8)!.on).toBe('2027-01-10')
    expect(marks.find((m) => m.km === 10)!.on).toBeNull()
    expect(marks[marks.length - 1]).toMatchObject({ kind: 'race', on: null })
    expect(runTotals(plan, plan.run!)[0]).toMatchObject({ n: 1, done: 9 })
  })
})

describe('changing it', () => {
  it('carries on from the same week for new days or a new time, and starts again for a new goal', () => {
    const plan = rollWeek(planWith({ raceOn: '2027-04-11' }), week(5))
    const days = setRun(plan, setup({ raceOn: '2027-04-11', days: [0, 2, 5], longDay: 5, targetSec: 7200 }), week(5))
    expect(runWeekOn(days.run!, days.weekOf)).toBe(5)
    const other = setRun(plan, setup({ distance: '10k' }), week(5))
    expect(runWeekOn(other.run!, other.weekOf)).toBe(1)
    expect(weekdayOn(raceDayOf(other.run!))).toBe(6)
  })
})

describe('changing it late in the plan', () => {
  it('keeps a race day already set, however near it is now', () => {
    const was = newRunPlan(setup({ raceOn: '2027-04-11' }), '2027-01-04')
    const late = '2027-03-15'
    const next = setup({ raceOn: '2027-04-11', days: [2, 6] })
    expect(runProblem(next, late, was)).toBeNull()
    expect(newRunPlan(next, late, was)).toMatchObject({ startedOn: was.startedOn, weeks: was.weeks, days: [2, 6] })
    // A different race day, or a longer race, is a new plan and has to fit.
    expect(runProblem(setup({ raceOn: '2027-04-04' }), late, was)).toBe('too-soon')
    expect(runProblem(setup({ distance: 'marathon', raceOn: '2027-04-11' }), late, was)).toBe('too-soon')
  })
})

describe('the calendar', () => {
  it('has every run to race day on its own date, and the gym every week', () => {
    const plan = planWith({ raceOn: '2027-04-11' })
    const ics = trainingCalendar(plan, 'https://x.test', MON).replace(/\r\n /g, '')
    expect(ics).toContain('DTSTART;TZID=Europe/London:20270411')
    expect(ics.match(/SUMMARY:Race day: Half marathon/g)).toHaveLength(1)
    const dated = ics.split('BEGIN:VEVENT').filter((e) => /UID:training-u1-run-/.test(e))
    expect(dated.length).toBeGreaterThan(35)
    expect(dated.every((e) => !e.includes('RRULE'))).toBe(true)
    expect(ics.match(/RRULE/g)).toHaveLength(3)
  })
})

it('has a pace for every effort, for working out times', () => {
  for (const e of ['walk', 'easy', 'steady', 'tempo', 'fast', 'goal', 'hill'] as const) for (const b of RUN_BASES) expect(secPerKm(e, setup({ base: b }))).toBeGreaterThan(150)
})

describe('running without an event', () => {
  const on = (aim: NonNullable<RunSetup['aim']>, over: Partial<RunSetup> = {}): RunSetup => normaliseRun({ mode: 'ongoing', aim, base: '5k', days: [1, 3, 6], longDay: 6, ...over })!
  const kinds = (s: RunSetup, n: number) => runsForWeek({ run: newRunPlan(s, '2027-01-04'), prefs: { minutes: 45, avoid: [] } }, addDays('2027-01-04', (n - 1) * 7)).map((r) => r.workout.kind)
  const PACE = ['steady', 'hills', 'tempo', 'intervals']

  it('starts on the next running day, three a week, with no race', () => {
    // A Tuesday: Sophie runs today.
    const plan = setRun(newPlan('u1', prefs, day(1)), on('steady'), day(1))
    expect(runsOf(plan).map((s) => s.day)).toEqual([1, 3, 6])
    expect(plan.run).toMatchObject({ mode: 'ongoing', aim: 'steady', raceOn: null, targetSec: null, weeks: 0, startedOn: '2027-01-04' })
    expect(runStatus(plan, plan.run!)).toMatchObject({ week: 1, raceOn: null, finished: false })
  })

  it('rolls on: three full weeks and a lighter one, never a taper or a race', () => {
    for (const aim of ['steady', 'quicker', 'further', 'both'] as const) {
      for (const base of RUN_BASES) {
        const run = newRunPlan(on(aim, { base, topKm: topChoices(base)[2] }), '2027-01-04')
        const weeks = runWeeks(run, 60)
        expect(weeks).toHaveLength(60)
        const after = weeks.filter((w) => w.kind !== 'run-walk')
        expect(after.every((w) => w.kind === (w.n % 4 === 0 ? 'lighter' : 'build'))).toBe(true)
        expect(runWeekOn(run, addDays('2027-01-04', 7 * 300))).toBe(301)
        // Whatever week they're in, the same week looks the same.
        expect(runWeeks(run, 13)).toEqual(weeks.slice(0, 13))
        const full = after.filter((w) => w.kind === 'build').map((w) => w.longKm)
        for (let i = 1; i < full.length; i++) expect(full[i] - full[i - 1]).toBeLessThanOrEqual(stepUp(full[i - 1]) + 0.01)
        const top = Math.max(...full)
        expect(top).toBe(aim === 'further' || aim === 'both' ? run.topKm : BASE_KM[base] || 5)
        for (const w of weeks) expect(runsForWeek({ run, prefs: { minutes: 45, avoid: [] } }, w.weekOf).map((r) => r.day)).toEqual([1, 3, 6])
      }
    }
  })

  it('has a faster run only for getting quicker, and none in a lighter week', () => {
    const fast = (s: RunSetup, n: number) => kinds(s, n).filter((k) => PACE.includes(k)).length
    expect([2, 3, 5, 6].map((n) => fast(on('quicker'), n))).toEqual([1, 1, 1, 1])
    expect([2, 3, 5, 6].map((n) => fast(on('both'), n))).toEqual([1, 1, 1, 1])
    expect([2, 3, 5, 6].map((n) => fast(on('steady'), n))).toEqual([0, 0, 0, 0])
    expect([2, 3, 5, 6].map((n) => fast(on('further'), n))).toEqual([0, 0, 0, 0])
    expect(fast(on('quicker'), 4)).toBe(0)
    const knees = newRunPlan(on('both'), '2027-01-04')
    for (const w of runWeeks(knees, 12)) expect(runsForWeek({ run: knees, prefs: { minutes: 45, avoid: ['knees'] } }, w.weekOf).every((r) => ['easy', 'long'].includes(r.workout.kind))).toBe(true)
  })

  it('works on one run a week, taking turns for quicker and further', () => {
    const one = { days: [6], longDay: 6 } as Partial<RunSetup>
    expect(runProblem(on('both', one), '2027-01-04')).toBeNull()
    const seen = [2, 3, 5, 6, 7].map((n) => kinds(on('both', one), n))
    expect(seen.every((k) => k.length === 1)).toBe(true)
    expect(seen.some((k) => k[0] === 'long') && seen.some((k) => PACE.includes(k[0]))).toBe(true)
  })

  it('starts a block again for a new aim, and carries on for new days', () => {
    const plan = rollWeek(setRun(newPlan('u1', prefs, MON), on('steady'), MON), week(9))
    expect(setRun(plan, on('steady', { days: [2, 5], longDay: 5 }), week(9)).run!.startedOn).toBe('2027-01-04')
    expect(setRun(plan, on('further'), week(9)).run!.startedOn).toBe('2027-03-01')
    // To an event and back.
    const event = setRun(plan, setup(), week(9))
    expect(event.run!.weeks).toBeGreaterThan(0)
    expect(setRun(event, on('steady'), week(9)).run).toMatchObject({ mode: 'ongoing', weeks: 0 })
  })

  it('shows the last block, this one and the next; and marks firsts, never a finish', () => {
    const plan = rollWeek(setRun(newPlan('u1', prefs, MON), on('further', { topKm: 10 }), MON), week(10))
    expect(runTotals(plan, plan.run!).map((r) => r.n)).toEqual([5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16])
    expect(runMilestones(plan, plan.run!).map((m) => m.id)).toEqual(['first', 'km-8', 'km-10'])
  })

  it('keeps a run of their own, and their times over 3 or 5 km', () => {
    const plan = planWith()
    const runLog = addOwnRun(plan, { on: '2027-01-02', km: 5.1, sec: 1530 }, 'a')
    expect(runLog[0]).toMatchObject({ session: 'own-a', km: 5.1 })
    expect(timedRuns(runLog)).toEqual({ km: 5, times: [{ on: '2027-01-02', sec: 1500 }] })
    expect(timedRuns([{ on: '2027-01-01', km: 3, sec: 1000, kind: 'easy', session: 'x' }])!.km).toBe(3)
    expect(timedRuns([])).toBeNull()
  })
})

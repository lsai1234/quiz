/**
 * The training week as a calendar file: each session repeats weekly on its
 * day, for 12 weeks, at their usual training time (6pm when they didn't say),
 * as long as it takes. Starts this week, or next week for a day already gone.
 * A running plan's runs are different every week, so each one is its own event
 * on its own date, up to race day.
 * The words are the plan's (`./copy`) and say only what and when.
 */
import { TRAINING_COPY as C } from './copy'
import { mondayOf } from './generate'
import { sessionLength, sessionTitle } from './view'
import type { TrainingPlan } from './types'
import { addDays, gymDays, isOngoing, isRun, runMinutes, runsForWeek, runWeekOn, runWeeks } from './run'
import { DISTANCE_COPY, RUN_COPY as R } from './run-copy'
import { kmText, runLine, runTitle } from './run-view'

const BYDAY = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU']
const DEFAULT_AT = 18 * 60
/** A weekend run, when they haven't said when they train. */
const WEEKEND_AT = 9 * 60
const pad = (n: number) => String(n).padStart(2, '0')

/** RFC 5545 text: escape, then fold at 75 octets. */
function esc(text: string): string {
  return text.replace(/\\/g, '\\\\').replace(/;/g, '\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n')
}
function fold(line: string): string {
  const out: string[] = []
  let rest = line
  while (Buffer.byteLength(rest, 'utf8') > 75) {
    let cut = 75
    while (Buffer.byteLength(rest.slice(0, cut), 'utf8') > 75) cut--
    out.push(rest.slice(0, cut))
    rest = ' ' + rest.slice(cut)
  }
  out.push(rest)
  return out.join('\r\n')
}

export function trainingCalendar(plan: TrainingPlan, baseUrl: string, now = new Date()): string {
  const monday = new Date(`${mondayOf(now)}T00:00:00Z`)
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
  const stamp = now.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
  const at = plan.prefs.trainAt ?? DEFAULT_AT
  const clock = (min: number) => `${pad(Math.floor(min / 60))}${pad(min % 60)}00`
  const time = clock(at)
  const events = plan.sessions.filter((s) => !isRun(s)).map((s, i) => {
    const d = new Date(monday)
    d.setUTCDate(d.getUTCDate() + s.day)
    if (d.getTime() < today) d.setUTCDate(d.getUTCDate() + 7)
    const date = `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}`
    const minutes = sessionLength(s)
    return [
      'BEGIN:VEVENT',
      `UID:training-${plan.userId}-${s.id}-${i}@chrgd`,
      `DTSTAMP:${stamp}`,
      `DTSTART;TZID=Europe/London:${date}T${time}`,
      `DURATION:PT${minutes}M`,
      `RRULE:FREQ=WEEKLY;BYDAY=${BYDAY[s.day]};COUNT=12`,
      `SUMMARY:${esc(C.calendarEvent(sessionTitle(s), minutes))}`,
      `DESCRIPTION:${esc(`${C.calendarBody} ${baseUrl}/myhub/training`)}`,
      `URL:${baseUrl}/myhub/training`,
      'END:VEVENT',
    ]
  })
  const todayYmd = new Date(today).toISOString().slice(0, 10)
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//CHRGD//Training plan//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', ...events.flat(), ...runEvents(plan, baseUrl, stamp, todayYmd, clock).flat(), 'END:VCALENDAR']
    .map(fold)
    .join('\r\n')
}

/** Every run from today to race day (the next eight weeks without one), each on its own date: this week's as it stands, the rest as planned. */
function runEvents(plan: TrainingPlan, baseUrl: string, stamp: string, today: string, clock: (min: number) => string): string[][] {
  const run = plan.run
  if (!run || run.done) return []
  const gym = gymDays(plan.sessions)
  const runs = runWeeks(run, isOngoing(run) ? (runWeekOn(run, plan.weekOf) ?? 1) + 7 : undefined)
    .filter((w) => w.weekOf >= plan.weekOf)
    .flatMap((w) =>
      w.weekOf === plan.weekOf
        ? plan.sessions.filter(isRun).filter((s) => !s.skipped).map((s) => ({ on: addDays(w.weekOf, s.day), workout: s.run, day: s.day }))
        : runsForWeek({ run, prefs: plan.prefs, gym }, w.weekOf).map((r) => ({ on: addDays(w.weekOf, r.day), workout: r.workout, day: r.day })),
    )
    .filter((r) => r.on >= today)
  const name = DISTANCE_COPY[run.distance].name
  return runs.map(({ on, workout, day }) => {
    const race = workout.kind === 'race'
    const at = plan.prefs.trainAt != null && !race ? plan.prefs.trainAt : day >= 5 || race ? WEEKEND_AT : DEFAULT_AT
    const title = race ? (run.raceOn ? R.calendarRace(name) : R.calendarOwn(name)) : workout.kind === 'run-walk' ? runTitle(workout) : `${runTitle(workout)}, ${kmText(workout.km)}`
    return [
      'BEGIN:VEVENT',
      `UID:training-${plan.userId}-run-${on}@chrgd`,
      `DTSTAMP:${stamp}`,
      `DTSTART;TZID=Europe/London:${on.replace(/-/g, '')}T${clock(at)}`,
      `DURATION:PT${runMinutes(workout, run)}M`,
      `SUMMARY:${esc(title)}`,
      `DESCRIPTION:${esc(`${runLine(workout)}. ${baseUrl}/myhub/training`)}`,
      `URL:${baseUrl}/myhub/training`,
      'END:VEVENT',
    ]
  })
}

'use client'

import { useMemo, useState } from 'react'
import { Button, Input, Note, Segmented, Select } from '@/components/system'
import { BASE_COPY, DISTANCE_COPY, RUN_COPY as R, daysPhrase } from '@/lib/training/run-copy'
import { WEEKDAY_LONG } from '@/lib/training/copy'
import { carriesOn, minWeeks, mondayOn, newRunPlan, predictedSec, runProblem, runWeekOn, runWeeks, RUNS_PER_WEEK, soonestRace, suggestRunDays, targetIsAhead } from '@/lib/training/run'
import { dayText, kmText, shortDay, timeText } from '@/lib/training/run-view'
import { RUN_BASES, RUN_DISTANCES, type Area, type RunBase, type RunDistance, type RunPlan, type RunSetup, type Weekday } from '@/lib/training/types'
import { DayToggles, Field } from './PrefsFields'
import { stack } from './styles'

/**
 * The running goal's fields, shared by the first setup and the running sheet:
 * the distance, where they are now, finish it or a time, race day, how often
 * and on which days, and a recent time for their paces. What it comes to (how
 * many weeks, the longest run) is worked out as they choose, the same way the
 * server will; a race too close to build up to safely says so, with the
 * soonest day that works.
 */

interface Clock {
  h: string
  m: string
  s: string
}
const EMPTY: Clock = { h: '', m: '', s: '' }

export interface RunDraft {
  distance: RunDistance
  base: RunBase | null
  aim: 'finish' | 'time'
  target: Clock
  raceOn: string
  days: Weekday[]
  longDay: Weekday
  /** They've chosen their own days: a change to the gym days leaves them be. */
  ownDays: boolean
  recent: RunDistance | null
  recentTime: Clock
}

const today = () => new Date().toISOString().slice(0, 10)
const digits = (v: string, max: number) => {
  const n = v.replace(/\D/g, '').slice(0, 2)
  return n && Number(n) > max ? String(max) : n
}
const toSec = (c: Clock): number | null => {
  const t = Number(c.h || 0) * 3600 + Number(c.m || 0) * 60 + Number(c.s || 0)
  return t > 0 ? t : null
}
const toClock = (sec: number | null | undefined): Clock =>
  sec ? { h: sec >= 3600 ? String(Math.floor(sec / 3600)) : '', m: String(Math.floor((sec % 3600) / 60)), s: sec % 60 ? String(sec % 60).padStart(2, '0') : '' } : EMPTY

export function newRunDraft(distance: RunDistance, gym: Weekday[]): RunDraft {
  return { distance, base: null, aim: 'finish', target: EMPTY, raceOn: '', ...suggestRunDays(gym, 3), ownDays: false, recent: null, recentTime: EMPTY }
}

export function draftFrom(run: RunPlan): RunDraft {
  return {
    distance: run.distance,
    base: run.base,
    aim: run.targetSec != null ? 'time' : 'finish',
    target: toClock(run.targetSec),
    raceOn: run.raceOn ?? '',
    days: run.days,
    longDay: run.longDay,
    ownDays: true,
    recent: run.recent?.distance ?? null,
    recentTime: toClock(run.recent?.sec),
  }
}

/** Still the goal they're running for, with new days or a new time: where they started doesn't change. */
const sameGoal = (d: RunDraft, was: RunPlan | null | undefined): was is RunPlan => Boolean(was && was.distance === d.distance && was.raceOn === (d.raceOn || null))

/** The draft as a setup, or null while there's something left to choose. */
export function completeRun(draft: RunDraft, was?: RunPlan | null): RunSetup | null {
  const d = sameGoal(draft, was) ? { ...draft, base: was.base } : draft
  const target = d.aim === 'time' ? toSec(d.target) : null
  if (!d.base || (d.aim === 'time' && target == null) || !d.days.includes(d.longDay)) return null
  const per = RUNS_PER_WEEK[d.base]
  if (d.days.length < per.min || d.days.length > per.max) return null
  const recent = d.recent ? toSec(d.recentTime) : null
  if (d.recent && recent == null) return null
  return { distance: d.distance, base: d.base, targetSec: target, raceOn: d.raceOn || null, recent: d.recent && recent ? { distance: d.recent, sec: recent } : null, days: d.days, longDay: d.longDay }
}

/** What's still to fill in, in words; null when nothing is. */
export function runMissing(d: RunDraft, was?: RunPlan | null): string | null {
  if (!d.base && !sameGoal(d, was)) return R.missing.base
  if (d.aim === 'time' && toSec(d.target) === null) return R.missing.time
  if (d.recent && toSec(d.recentTime) === null) return R.missing.recent
  return null
}

/** Ready to send: complete, and it can be planned. */
export function plannableRun(d: RunDraft, was?: RunPlan | null): RunSetup | null {
  const s = completeRun(d, was)
  return s && runProblem(s, today(), was) === null ? s : null
}

function TimeFields({ legend, value, onChange, name }: { legend: string; value: Clock; onChange: (c: Clock) => void; name: string }) {
  const set = (k: keyof Clock, max: number) => (e: { target: { value: string } }) => onChange({ ...value, [k]: digits(e.target.value, max) })
  return (
    <div role="group" aria-label={legend} className="grid grid-cols-3" style={{ gap: 'var(--space-2)' }} data-time={name}>
      <Input label={R.hours} inputMode="numeric" autoComplete="off" placeholder="0" value={value.h} onChange={set('h', 9)} />
      <Input label={R.minutes} inputMode="numeric" autoComplete="off" placeholder="00" value={value.m} onChange={set('m', 59)} />
      <Input label={R.seconds} inputMode="numeric" autoComplete="off" placeholder="00" value={value.s} onChange={set('s', 59)} />
    </div>
  )
}

export function RunFields({
  value,
  onChange,
  gym,
  avoid,
  withDistance = true,
  was = null,
}: {
  value: RunDraft
  onChange: (d: RunDraft) => void
  gym: Weekday[]
  avoid: Area[]
  withDistance?: boolean
  /** The running plan they're changing. */
  was?: RunPlan | null
}) {
  const set = (patch: Partial<RunDraft>) => onChange({ ...value, ...patch })
  const going = sameGoal(value, was)
  const base = going ? was.base : value.base
  const per = base ? RUNS_PER_WEEK[base] : { min: 2, max: 5 }
  const [count, setCount] = useState(value.days.length)
  const pickCount = (n: number) => {
    setCount(n)
    set({ ...suggestRunDays(gym, n), ownDays: false })
  }
  const loads = avoid.filter((a) => a === 'knees' || a === 'ankles' || a === 'hips')

  return (
    <div style={stack('var(--space-6)')} data-run-fields>
      {withDistance && (
        <Field title={R.distanceLabel}>
          <Segmented label={R.distanceLabel} columns={2} value={value.distance} onChange={(distance) => set({ distance })} options={RUN_DISTANCES.map((d) => ({ value: d, label: DISTANCE_COPY[d].label }))} />
        </Field>
      )}

      {/* Asked for a new goal; carrying on with the one they have, it's where they started. */}
      {!going && (
        <Field title={R.baseLabel}>
          <Segmented
            label={R.baseLabel}
            columns={2}
            value={value.base}
            onChange={(base) => {
              const max = RUNS_PER_WEEK[base].max
              // Fewer runs where the plan starts gently.
              if (value.days.length > max) {
                setCount(max)
                set({ base, ...suggestRunDays(gym, max), ownDays: false })
              } else set({ base })
            }}
            options={RUN_BASES.map((b) => ({ value: b, label: BASE_COPY[b].label, sub: BASE_COPY[b].sub }))}
          />
        </Field>
      )}

      <Field title={R.aimLabel}>
        <div style={stack('var(--space-3)')}>
          <Segmented
            label={R.aimLabel}
            columns={2}
            value={value.aim}
            onChange={(aim) => set({ aim })}
            options={[
              { value: 'finish' as const, label: R.aimFinish, sub: R.aimFinishSub },
              { value: 'time' as const, label: R.aimTime, sub: R.aimTimeSub },
            ]}
          />
          {value.aim === 'time' && <TimeFields legend={R.targetLabel} name="target" value={value.target} onChange={(target) => set({ target })} />}
        </div>
      </Field>

      <Field title={R.dateLabel} hint={R.dateHint}>
        <div className="flex items-center" style={{ gap: 'var(--space-2)' }}>
          <div className="min-w-0" style={{ flex: 1 }}>
            <Input label={R.dateLabel} hideLabel type="date" min={today()} value={value.raceOn} onChange={(e) => set({ raceOn: e.target.value })} data-run-date />
          </div>
          {value.raceOn && (
            <Button variant="ghost" size="sm" onClick={() => set({ raceOn: '' })}>
              {R.dateClear}
            </Button>
          )}
        </div>
      </Field>

      <Field title={R.countLabel}>
        <Segmented label={R.countLabel} columns="wrap" value={count} onChange={pickCount} options={Array.from({ length: per.max - per.min + 1 }, (_, i) => per.min + i).map((n) => ({ value: n, label: String(n), ariaLabel: `${n} runs a week` }))} />
      </Field>

      <Field title={R.daysLabel} hint={R.daysHint(gym.length ? daysPhrase([...gym].sort((a, b) => a - b)) : null)}>
        <div style={stack('var(--space-3)')} data-run-days>
          <DayToggles
            label={R.daysLabel}
            value={value.days}
            onChange={(days) => {
              setCount(Math.min(per.max, Math.max(per.min, days.length)))
              set({ days, longDay: days.includes(value.longDay) ? value.longDay : (days[days.length - 1] ?? value.longDay), ownDays: true })
            }}
          />
          {(value.days.length < per.min || value.days.length > per.max) && <Note tone="attention">{R.daysCount(value.days.length < per.min ? per.min : per.max)}</Note>}
          {value.days.length > 0 && (
            <Select label={R.longLabel} value={value.longDay} onChange={(e) => set({ longDay: Number(e.target.value) as Weekday, ownDays: true })} data-run-long>
              {value.days.map((d) => (
                <option key={d} value={d}>
                  {WEEKDAY_LONG[d]}
                </option>
              ))}
            </Select>
          )}
          {new Set([...value.days, ...gym]).size === 7 && <Note tone="info">{R.noRestDay}</Note>}
        </div>
      </Field>

      <Field title={R.recentLabel} hint={R.recentHint}>
        <div style={stack('var(--space-3)')}>
          <Select label={R.recentLabel} hideLabel value={value.recent ?? ''} onChange={(e) => set({ recent: (e.target.value || null) as RunDistance | null })} data-run-recent>
            <option value="">{R.recentNone}</option>
            {RUN_DISTANCES.map((d) => (
              <option key={d} value={d}>
                {DISTANCE_COPY[d].label}
              </option>
            ))}
          </Select>
          {value.recent && <TimeFields legend={R.recentLabel} name="recent" value={value.recentTime} onChange={(recentTime) => set({ recentTime })} />}
        </div>
      </Field>

      {loads.length > 0 && <Note tone="attention">{R.easyOnly(loads)}</Note>}
      <Outcome value={value} onChange={onChange} was={was} />
    </div>
  )
}

/** What the choices come to, or what stands in the way, in words. */
function Outcome({ value, onChange, was }: { value: RunDraft; onChange: (d: RunDraft) => void; was: RunPlan | null }) {
  // Whether the race day works doesn't wait for the times to be filled in.
  const setup = completeRun({ ...value, aim: toSec(value.target) === null ? 'finish' : value.aim, recent: toSec(value.recentTime) === null ? null : value.recent }, was)
  const key = JSON.stringify(setup)
  const said = useMemo(() => {
    if (!setup) return null
    const now = today()
    const problem = runProblem(setup, now, was)
    const name = DISTANCE_COPY[setup.distance].name
    if (problem) {
      const text = problem === 'too-soon' ? R.problem['too-soon'](minWeeks(setup.distance, setup.base), name.toLowerCase() === '5k' || name.toLowerCase() === '10k' ? name : name.toLowerCase(), dayText(soonestRace(setup, now), now)) : R.problem[problem]
      // The furthest shorter one there's time for.
      const shorter = problem === 'too-soon' ? ([...RUN_DISTANCES].reverse().find((d) => RUN_DISTANCES.indexOf(d) < RUN_DISTANCES.indexOf(setup.distance) && runProblem({ ...setup, distance: d, targetSec: null }, now) === null) ?? null) : null
      return { problem, text, shorter }
    }
    const run = newRunPlan(setup, now, was)
    const n = carriesOn(setup, was, now) ? runWeekOn(run, mondayOn(now)) : null
    const top = runWeeks(run).reduce((a, b) => (b.longKm > a.longKm ? b : a))
    const p = predictedSec(setup)
    const lower = name.endsWith('K') ? name : name.toLowerCase()
    return {
      problem: null,
      text: n ? R.carriesOn(n, run.weeks) : setup.raceOn ? R.lengthTo(run.weeks, dayText(setup.raceOn, now)) : R.usualLength(run.weeks, lower),
      longest: top.longKm > 0 ? R.longestAt(kmText(top.longKm), shortDay(top.weekOf)) : null,
      predicted: p != null && setup.recent!.distance !== setup.distance ? R.predicted(timeText(p), lower) : null,
      ahead: targetIsAhead(setup),
      shorter: null,
    }
  }, [key]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!said) return null
  if (said.problem) {
    return (
      <div style={stack('var(--space-2)')} data-run-problem={said.problem}>
        <Note tone="attention" live="polite">
          {said.text}
          {said.shorter ? ` ${R.suggestShorter(DISTANCE_COPY[said.shorter].a)}` : ''}
        </Note>
        {said.shorter && (
          <div>
            <Button variant="secondary" size="sm" onClick={() => onChange({ ...value, distance: said.shorter!, aim: 'finish', target: EMPTY })} data-run-shorter>
              {DISTANCE_COPY[said.shorter].label}
            </Button>
          </div>
        )}
      </div>
    )
  }
  return (
    <div data-run-outcome>
      <Note tone={said.ahead ? 'attention' : 'info'} live="polite">
        {[said.text, said.longest, said.predicted, said.ahead ? R.targetAhead : null].filter(Boolean).join(' ')}
      </Note>
    </div>
  )
}

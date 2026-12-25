import { NextResponse } from 'next/server'
import { getOfferSettings } from '@/lib/offer/store'
import { coachingOn, trainerChecksPlans, trainerLive } from '@/lib/offer/settings'
import { publicTrainer } from '@/lib/trainer/public'
import { getHubUser } from '@/lib/auth/session'
import type { UserRecord } from '@/lib/db/users'
import { trainingAccess, trainingStart } from '@/lib/training/access'
import {
  addActivity,
  addExercise,
  addOwnExercise,
  addSession,
  MAX_EXERCISES,
  removeExercise,
  reorderExercises,
  setDose,
  changePrefs,
  moveSession,
  newPlan,
  rebuildSession,
  rebuildWeek,
  removeSession,
  rollWeek,
  setDone,
  setFelt,
  setLighter,
  setRun,
  setRunResult,
  setSets,
  setWeekMode,
  swapExercise,
  type PrefsPatch,
} from '@/lib/training/edit'
import { ownName } from '@/lib/training/own-name'
import { buildWeek, mondayOf, sameActivity, weekdayOf } from '@/lib/training/generate'
import { startProgramme } from '@/lib/training/programme'
import { newGoal, tickMilestone, withGoalDone } from '@/lib/training/goals'
import { missedSessions, nextFreeDay, rehome } from '@/lib/training/missed'
import { focusOf } from '@/lib/training/goal-picks'
import { addDays, addOwnRun, normaliseRun, runningThisWeek, runProblem, runStatus } from '@/lib/training/run'
import { RUN_COPY } from '@/lib/training/run-copy'
import { goalText } from '@/lib/training/run-view'
import { normaliseDraft, normalisePrefs, prefillPrefs } from '@/lib/training/prefs'
import type { TrainingState } from '@/lib/training/state'
import { getTraining, keepLogs, saveTraining, withKeptLogs, type TrainingRecord } from '@/lib/training/store'
import { getTutorials } from '@/lib/training/tutorials'
import { isExerciseId } from '@/lib/training/library'
import { MAX_SETS, normaliseLog, withLog, withSet } from '@/lib/training/progress'
import { ACTIVITY_KINDS, FELTS, type ActivityKind, type Felt, type StrengthSession, type Template, type TrainingPlan, type TrainingPrefs, type Weekday } from '@/lib/training/types'
import { logChange } from '@/lib/training/changes'
import { HEALTH_WORDING } from '@/lib/training/copy'
import { CHANGES_COPY, SETUP_FIELD } from '@/lib/training/changes-copy'
import { nameOf, sessionTitle } from '@/lib/training/view'

/**
 * GET  /api/hub/training → TrainingState
 * POST /api/hub/training { action, … } → TrainingState
 *
 * The member's training plan (hub). Signed-in members only, and only while
 * their hub is open (`trainingAccess`). Every change is one of the edits in
 * `lib/training/edit`; "build" and "rebuild" try AI first (`lib/training/ai`)
 * and keep the rules' week when it can't help.
 */

export const dynamic = 'force-dynamic'

async function stateFor(user: UserRecord, record: TrainingRecord, now: Date): Promise<TrainingState> {
  const access = await trainingAccess(user, now)
  if (!access.allowed) return { access, readiness: null, plan: null, draft: null, tutorials: {}, trainer: null, tips: {}, videos: {}, coaching: { coaching: false, video: false, programmes: false }, calendarUrl: null }
  const plan = record.plan ? rollWeek(record.plan, now) : null
  if (plan && plan !== record.plan) await saveTraining({ ...record, plan })
  const start = plan ? null : await trainingStart(user)
  const draft = start ? (record.setup?.prefs ?? prefillPrefs(start)) : null
  const draftKnown = Boolean(start && (record.setup || start.day || start.goals.length || start.training))
  const settings = await getOfferSettings()
  const trainer = trainerLive(settings) ? publicTrainer(settings.trainer, settings.services.training) : null
  const coaching = { coaching: coachingOn(settings, 'coaching'), video: coachingOn(settings, 'video'), programmes: coachingOn(settings, 'programmes') }
  const { getTrainerTips } = await import('@/lib/training/trainer-tips')
  const tips = trainer && coaching.coaching ? await getTrainerTips() : {}
  const { appBaseUrl } = await import('@/lib/notify')
  const { calendarFeedUrl } = await import('@/lib/training/live-calendar')
  const calendarUrl = plan?.calendarToken && coaching.coaching ? calendarFeedUrl(appBaseUrl(), plan.calendarToken) : null
  const { getThread, waitingFeedback } = await import('@/lib/trainer/store')
  const feedback = trainer ? waitingFeedback(await getThread(user.id)) : { exercises: [], plan: false }
  return { access, readiness: record.readiness, healthCheck: settings.services.healthQuestions ? 'questions' : 'statement', plan, draft, draftRun: plan ? null : (record.setup?.run ?? null), draftKnown, tutorials: await getTutorials(), trainer, tips, coaching, calendarUrl, videos: await videosFor(coaching.video), feedback }
}

export async function GET() {
  const user = await getHubUser()
  if (!user) return NextResponse.json({ error: 'Not signed in' }, { status: 401 })
  const now = new Date()
  return NextResponse.json(await stateFor(user, await getTraining(user.id), now))
}

const weekday = (v: unknown): Weekday | null => (Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 6 ? (v as Weekday) : null)
const text = (v: unknown, max = 60): string | null => (typeof v === 'string' && v.length > 0 && v.length <= max ? v : null)

export async function POST(req: Request) {
  const user = await getHubUser()
  if (!user) return NextResponse.json({ error: 'Not signed in' }, { status: 401 })
  const now = new Date()
  const access = await trainingAccess(user, now)
  if (!access.allowed) return NextResponse.json({ error: 'Not open' }, { status: 403 })

  let body: Record<string, unknown>
  try {
    body = (await req.json()) as Record<string, unknown>
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 })
  }

  let record = await getTraining(user.id)
  const bad = (error: string, status = 400) => NextResponse.json({ error }, { status })

  if (body.action === 'ready') {
    // Only that it was done, and when: never the answers (they never leave the page).
    record = { ...record, readiness: { cleared: true, at: now.toISOString(), wording: HEALTH_WORDING, asked: 'questions' } }
    await saveTraining(record)
    return NextResponse.json(await stateFor(user, record, now))
  }

  if (body.action === 'draft') {
    if (record.plan) return bad('There’s a plan already', 409)
    const prefs = normaliseDraft(body.prefs)
    if (!prefs || JSON.stringify(body.run ?? null).length > 2000) return bad('That can’t be saved')
    record = { ...record, setup: { prefs, run: body.run ?? null, at: now.toISOString() } }
    await saveTraining(record)
    return NextResponse.json(await stateFor(user, record, now))
  }

  if (body.action === 'reset') {
    // The plan goes; what they lifted and ran is kept for the next one.
    record = keepLogs(record)
    await saveTraining(record)
    return NextResponse.json(await stateFor(user, record, now))
  }

  if (body.action === 'build') {
    if (!record.readiness) {
      if ((await getOfferSettings()).services.healthQuestions) return bad('Readiness check first', 409)
      // The line under their week is all that's asked: keep which wording they were shown, and when.
      record = { ...record, readiness: { cleared: true, at: now.toISOString(), wording: HEALTH_WORDING, asked: 'statement' } }
    }
    const prefs = normalisePrefs(body.prefs, body.run != null)
    if (!prefs) return bad('That setup can’t make a plan')
    // A running goal set with it: checked the same way as one set later.
    const running = body.run == null ? null : normaliseRun(body.run)
    if (body.run != null && (!running || runProblem(running, now.toISOString().slice(0, 10)))) return bad('That running goal can’t be planned')
    const seed = record.plan ? record.plan.seed + 1 : 0
    // The rule-based builder, instantly: AI never writes to a member's plan
    // unreviewed. It only drafts changes for the trainer to approve.
    const sessions = buildWeek(prefs, seed, weekdayOf(now))
    const before = record.plan
    const fresh = withKeptLogs(newPlan(user.id, prefs, now, seed, sessions, 'rules'), record)
    let built = logChange(fresh, { by: 'you', text: CHANGES_COPY.built }, now)
    if (running) built = logChange(withRunGoal(setRun(built, running, now)), { by: 'you', text: RUN_COPY.changedSet(goalText(running)) }, now)
    record = { ...record, plan: await queueCheck(built, now), kept: null, setup: null }
    await saveTraining(record)
    await tellTrainer(user.id, before, record.plan)
    return NextResponse.json(await stateFor(user, record, now))
  }

  const current = record.plan ? rollWeek(record.plan, now) : null
  if (!current) return bad('No plan yet', 409)
  let plan: TrainingPlan | null = current

  switch (body.action) {
    case 'prefs': {
      const patchRaw = body.patch && typeof body.patch === 'object' ? (body.patch as Record<string, unknown>) : null
      if (!patchRaw) return bad('Nothing to change')
      // Check the whole setup as it would be after the change.
      // A focus on its own is the way to change it from before there was a list of goals.
      const list = 'focus' in patchRaw && !('goals' in patchRaw) ? { goals: undefined } : {}
      const merged = normalisePrefs({ ...current.prefs, ...list, ...patchRaw, activities: current.prefs.activities }, runningThisWeek(current))
      if (!merged) return bad('That setup can’t make a plan')
      const patch: PrefsPatch = {}
      for (const k of ['days', 'minutes', 'minutesOn', 'focus', 'goals', 'goalNote', 'split', 'equipment', 'experience', 'avoid', 'trainAt'] as const) {
        if (k in patchRaw) Object.assign(patch, { [k]: merged[k] })
      }
      plan = changePrefs(current, patch, now)
      // Running taken off their goals: the runs come out with it.
      if (patch.goals && !patch.goals.includes('run') && plan.run) plan = setRun(plan, null, now)
      break
    }
    case 'add-activity': {
      const day = weekday(body.day)
      const kind = ACTIVITY_KINDS.includes(body.kind as ActivityKind) ? (body.kind as ActivityKind) : null
      if (day === null || !kind) return bad('Pick a day and an activity')
      const checked = normalisePrefs({ ...current.prefs, activities: [...current.prefs.activities, { day, kind, minutes: body.minutes, name: body.name }] })
      const added = checked?.activities.find((a) => sameActivity(a, { day, kind, name: kind === 'other' ? (ownName(body.name) ?? undefined) : undefined }))
      if (!added) return bad('That activity can’t be added')
      if ((kind === 'run' || kind === 'jog') && runningThisWeek(current)) return bad('Runs come from the running plan')
      plan = addActivity(current, added, now)
      break
    }
    case 'remove': {
      const id = text(body.sessionId)
      if (!id) return bad('Which session?')
      plan = removeSession(current, id, now)
      break
    }
    case 'move': {
      const id = text(body.sessionId)
      const day = weekday(body.day)
      if (!id || day === null) return bad('Which session, and to which day?')
      plan = moveSession(current, id, day, now, { scope: body.scope === 'week' ? 'week' : 'always', both: body.both === true })
      break
    }
    case 'swap': {
      const id = text(body.sessionId)
      const from = text(body.from)
      const to = text(body.to)
      if (!id || !from || !to) return bad('Which exercise?')
      // The whole library, and their own: the screen says what suits their kit.
      plan = swapExercise(current, id, from, to, now, { any: true })
      if (!plan) return bad('That can’t go there')
      plan = markSwapped(plan, id, to)
      break
    }
    /* ── Theirs to change ── */
    case 'add-session': {
      const day = weekday(body.day)
      const template = body.template === undefined ? null : ADD_TEMPLATES.find((t) => t === body.template)
      if (day === null || template === undefined) return bad('Which session, and on which day?')
      const added = addSession(current, day, template ? { template } : { name: String(body.name ?? '') }, now)
      if (!added) return bad('That can’t go there')
      plan = added.plan
      break
    }
    case 'add-exercise': {
      const id = text(body.sessionId)
      const ex = text(body.exerciseId)
      if (!id || !ex) return bad('Which exercise?')
      plan = addExercise(current, id, ex, now)
      if (!plan) return bad('That can’t go there')
      break
    }
    case 'custom-exercise': {
      const made = addOwnExercise(current, body.name, body.unit === 'seconds' ? 'seconds' : 'reps', now)
      if (!made) return bad('Give it a name')
      const id = text(body.sessionId)
      const from = text(body.from)
      if (!id) {
        plan = made.plan
        break
      }
      const put = from ? swapExercise(made.plan, id, from, made.id, now, { any: true }) : addExercise(made.plan, id, made.id, now)
      if (!put) return bad('That’s in this session already')
      plan = from ? markSwapped(put, id, made.id) : put
      break
    }
    case 'remove-exercise': {
      const id = text(body.sessionId)
      const ex = text(body.exerciseId)
      plan = id && ex ? removeExercise(current, id, ex, now) : null
      if (!plan) return bad('Which exercise?')
      break
    }
    case 'reorder': {
      const id = text(body.sessionId)
      const order = Array.isArray(body.order) && body.order.length <= MAX_EXERCISES && body.order.every((x) => text(x)) ? (body.order as string[]) : null
      plan = id && order ? reorderExercises(current, id, order, now) : null
      if (!plan) return bad('In what order?')
      break
    }
    case 'dose': {
      const id = text(body.sessionId)
      const ex = text(body.exerciseId)
      const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined)
      plan = id && ex ? setDose(current, id, ex, { sets: n(body.sets), low: n(body.low), high: n(body.high), restSec: n(body.restSec) }, now) : null
      if (!plan) return bad('Which exercise?')
      break
    }
    case 'note': {
      const ex = text(body.exerciseId)
      if (!ex || !known(current, ex) || typeof body.text !== 'string') return bad('Which exercise?')
      const { [ex]: _was, ...notes } = current.notes ?? {}
      const words = ownName(body.text, NOTE_MAX)
      plan = { ...current, notes: words ? { ...notes, [ex]: words } : notes, updatedAt: now.toISOString() }
      break
    }
    case 'rebuild-day': {
      const id = text(body.sessionId)
      const s = current.sessions.find((x): x is StrengthSession => x.id === id && x.type === 'strength')
      if (!s) return bad('Which session?')
      plan = rebuildSession(current, s.id, now)
      break
    }
    case 'rebuild-week': {
      plan = rebuildWeek(current, now)
      break
    }
    case 'done': {
      const id = text(body.sessionId)
      if (!id || typeof body.done !== 'boolean') return bad('Which session?')
      plan = setDone(current, id, body.done, now, body.early === true)
      break
    }
    case 'sets': {
      const id = text(body.sessionId)
      const ex = text(body.exerciseId)
      if (!id || !ex || typeof body.doneSets !== 'number' || !Number.isFinite(body.doneSets)) return bad('Which exercise?')
      plan = setSets(current, id, ex, body.doneSets, now)
      break
    }
    case 'log': {
      const ex = text(body.exerciseId)
      if (!ex || !known(current, ex)) return bad('Which exercise?')
      const entry = normaliseLog({ weightKg: body.weightKg, reps: body.reps })
      if (!entry) return bad('Add a weight or a number of reps')
      plan = { ...withLog(current, ex, { on: now.toISOString().slice(0, 10), ...entry }), updatedAt: now.toISOString() }
      break
    }
    case 'log-set': {
      const id = text(body.sessionId)
      const ex = text(body.exerciseId)
      const n = Number.isInteger(body.set) && (body.set as number) >= 1 && (body.set as number) <= MAX_SETS ? (body.set as number) : null
      const s = current.sessions.find((x) => x.id === id && x.type === 'strength')
      if (!id || !ex || !n || s?.type !== 'strength' || !s.exercises.some((p) => p.id === ex)) return bad('Which set?')
      const entry = normaliseLog({ weightKg: body.weightKg, reps: body.reps })
      const ticked = setSets(current, id, ex, Math.max(n, s.exercises.find((p) => p.id === ex)!.doneSets), now)
      plan = entry ? withSet(ticked, ex, now.toISOString().slice(0, 10), n, entry) : ticked
      break
    }
    case 'felt': {
      const ex = text(body.exerciseId)
      const felt = FELTS.includes(body.felt as Felt) ? (body.felt as Felt) : null
      if (!ex || !known(current, ex) || !felt) return bad('How did it feel?')
      plan = setFelt(current, ex, felt, now)
      break
    }
    case 'week-mode': {
      const kind = body.kind === 'busy' || body.kind === 'away' ? body.kind : body.kind === null ? null : undefined
      if (kind === undefined) return bad('Busy, away, or back to normal?')
      plan = setWeekMode(current, kind, now)
      break
    }
    case 'lighter': {
      const id = text(body.sessionId)
      if (!id || typeof body.on !== 'boolean') return bad('Which session?')
      plan = setLighter(current, id, body.on, now)
      break
    }
    case 'calendar-link': {
      // A live calendar address, or a new one in place of the old (which stops working).
      const { newCalendarToken, linkCalendar } = await import('@/lib/training/live-calendar')
      const token = newCalendarToken()
      await linkCalendar(token, user.id, current.calendarToken)
      plan = { ...current, calendarToken: token }
      break
    }
    case 'intro-seen': {
      plan = { ...current, introSeen: true }
      break
    }
    /* ── Programmes and goals (Phase 3) ── */
    case 'programme': {
      if (!(await phase3())) return bad('Not available', 404)
      if (body.weeks !== 8 && body.weeks !== 12) return bad('8 or 12 weeks?')
      plan = startProgramme(current, body.weeks, mondayOf(now))
      break
    }
    case 'programme-stop': {
      plan = { ...current, programme: null }
      break
    }
    case 'programme-close': {
      if (!current.programme) return bad('No programme')
      plan = { ...current, programme: { ...current.programme, endedOn: now.toISOString().slice(0, 10) } }
      break
    }
    case 'goal': {
      if (!(await phase3())) return bad('Not available', 404)
      if (body.kind === null) {
        plan = { ...current, goal: null }
        break
      }
      const goal = newGoal(current, { kind: body.kind, exerciseId: body.exerciseId, targetKg: body.targetKg }, now)
      if (!goal) return bad('That goal doesn’t fit')
      plan = withGoalDone({ ...current, goal }, now)
      break
    }
    case 'goal-tick': {
      const id = text(body.id)
      if (!id) return bad('Which milestone?')
      plan = tickMilestone(current, id, now)
      break
    }
    /* ── Running ── */
    case 'run': {
      if (body.run === null) {
        plan = withRunGoal(setRun(current, null, now))
        break
      }
      const running = normaliseRun(body.run)
      if (!running || runProblem(running, now.toISOString().slice(0, 10), current.run)) return bad('That running goal can’t be planned')
      plan = withRunGoal(setRun(current, running, now))
      break
    }
    case 'run-done': {
      const id = text(body.sessionId)
      const km = typeof body.km === 'number' && Number.isFinite(body.km) && body.km > 0 && body.km <= 100 ? Math.round(body.km * 100) / 100 : null
      const sec = typeof body.sec === 'number' && Number.isFinite(body.sec) && body.sec >= 60 && body.sec < 86_400 ? Math.round(body.sec) : null
      if (!id || km === null) return bad('How far did you go?')
      plan = setRunResult(current, id, km, sec, now)
      if (plan === current) return bad('Which run?')
      break
    }
    case 'log-run': {
      const today = now.toISOString().slice(0, 10)
      const on = text(body.on, 10)
      const km = typeof body.km === 'number' && Number.isFinite(body.km) && body.km > 0 && body.km <= 100 ? Math.round(body.km * 100) / 100 : null
      const sec = typeof body.sec === 'number' && Number.isFinite(body.sec) && body.sec >= 60 && body.sec < 86_400 ? Math.round(body.sec) : null
      if (km === null) return bad('How far did you go?')
      if (!on || !/^\d{4}-\d{2}-\d{2}$/.test(on) || on > today || on < addDays(today, -60)) return bad('Which day?')
      plan = { ...current, runLog: addOwnRun(current, { on, km, sec }, now.getTime().toString(36)), updatedAt: now.toISOString() }
      break
    }
    case 'missed': {
      const id = text(body.sessionId)
      const to = body.to === null ? null : weekday(body.to)
      if (!id || to === undefined || (body.to !== null && to === null)) return bad('Where to?')
      const missed = missedSessions(current, weekdayOf(now), mondayOf(now)).find((s) => s.id === id)
      if (!missed) return bad('That session isn’t missed')
      if (to !== null && nextFreeDay(current, weekdayOf(now)) !== to) return bad('That day isn’t free')
      plan = rehome(current, id, to, now)
      break
    }
    case 'reminders': {
      // Training emails: each off unless they turn it on.
      if (typeof body.days !== 'boolean' || typeof body.recap !== 'boolean') return bad('Which emails?')
      plan = { ...current, reminders: { days: body.days, recap: body.recap } }
      break
    }
    default:
      return bad('Unknown action')
  }

  // A goal's milestones tick themselves from what they log and tick.
  if (plan && GOAL_MOVES.has(String(body.action))) plan = withGoalDone(plan, now)
  // "What's changed": each real change, in words. Ticks and logs aren't changes.
  const said = plan ? changeText(String(body.action), body, current, plan) : null
  if (plan && said) plan = logChange(plan, { by: 'you', text: said }, now)
  // The trainer checks new plans: a week built again, a programme, a running goal. What members change themselves just happens.
  // (Taking the running plan out leaves nothing new to look at.)
  if (plan && RECHECK.has(String(body.action)) && !(body.action === 'run' && body.run === null)) plan = await queueCheck(plan, now)
  const before = record.plan
  record = { ...record, plan }
  await saveTraining(record)
  await tellTrainer(user.id, before, plan)
  return NextResponse.json(await stateFor(user, record, now))
}

const RECHECK = new Set(['rebuild-week', 'programme', 'run'])
const GOAL_MOVES = new Set(['log', 'log-set', 'done', 'sets', 'run-done', 'log-run'])

/** The shapes a session of the plan's can be added in. */
const ADD_TEMPLATES: Template[] = ['full-a', 'full-b', 'full-c', 'upper', 'lower', 'push', 'pull', 'legs', 'conditioning', 'mobility']
const NOTE_MAX = 200
/** In the library, or one of theirs. */
const known = (plan: TrainingPlan, id: string) => isExerciseId(id) || Boolean(plan.mine?.some((m) => m.id === id))

/** Programmes and goals are on (Settings → Training plan). */
async function phase3(): Promise<boolean> {
  return coachingOn(await getOfferSettings(), 'programmes')
}

/** Uploaded videos by exercise, while video is on (Phase 2). */
async function videosFor(on: boolean): Promise<Record<string, string>> {
  if (!on) return {}
  const { exerciseVideos } = await import('@/lib/media/exercise-videos')
  return exerciseVideos()
}

/** While the trainer checks plans, this one waits for their check. */
async function queueCheck(plan: TrainingPlan, now: Date): Promise<TrainingPlan> {
  const settings = await getOfferSettings()
  if (!trainerChecksPlans(settings)) return plan
  return { ...plan, check: { state: 'waiting', since: now.toISOString(), at: null, by: null } }
}

/** The founders' phones, when a plan starts waiting; not again while it already is. */
async function tellTrainer(userId: string, before: TrainingPlan | null, after: TrainingPlan | null): Promise<void> {
  if (after?.check?.state !== 'waiting' || before?.check?.state === 'waiting') return
  const { alertFoundersOfTrainer } = await import('@/lib/push/trainer-alert')
  await alertFoundersOfTrainer('plan-check', userId, (await getOfferSettings()).trainer.replyHours)
}

/** Running is one of their goals exactly while it's in their week. */
function withRunGoal(plan: TrainingPlan): TrainingPlan {
  const goals = plan.prefs.goals
  if (!goals || goals.includes('run') === Boolean(plan.run)) return plan
  const next = plan.run ? [...goals, 'run' as const] : goals.filter((g) => g !== 'run')
  return { ...plan, prefs: { ...plan.prefs, goals: next, focus: focusOf(next) } }
}

/** A member's own swap, marked: a rebuild names it before replacing it. */
function markSwapped(plan: TrainingPlan, sessionId: string, exerciseId: string): TrainingPlan {
  return {
    ...plan,
    sessions: plan.sessions.map((s) =>
      s.id === sessionId && s.type === 'strength' ? { ...s, exercises: s.exercises.map((x) => (x.id === exerciseId ? { ...x, swapped: true, changedBy: null } : x)) } : s,
    ),
  }
}

/** A change, in words, for "What's changed"; null for anything that isn't one (ticks, logs, links). */
function changeText(action: string, body: Record<string, unknown>, before: TrainingPlan, after: TrainingPlan): string | null {
  const c = CHANGES_COPY
  const titleOf = (id: unknown) => {
    const s = before.sessions.find((x) => x.id === id)
    return s ? sessionTitle(s).toLowerCase() : 'a session'
  }
  const nameIn = (plan: TrainingPlan, id: unknown) => nameOf(plan, String(id))
  switch (action) {
    case 'prefs': {
      const fields = Object.keys((body.patch as Record<string, unknown>) ?? {}).filter((k) => JSON.stringify(before.prefs[k as keyof TrainingPrefs]) !== JSON.stringify(after.prefs[k as keyof TrainingPrefs]))
      return fields.length ? c.setup(fields.map((k) => SETUP_FIELD[k] ?? k).join(', ')) : null
    }
    case 'swap':
      return c.swap(nameIn(before, body.from), nameIn(after, body.to))
    case 'add-exercise':
      return c.addExercise(nameIn(after, body.exerciseId), titleOf(body.sessionId))
    case 'custom-exercise': {
      const name = ownName(body.name) ?? ''
      return !body.sessionId ? null : body.from ? c.swap(nameIn(before, body.from), name) : c.addExercise(name, titleOf(body.sessionId))
    }
    case 'remove-exercise':
      return c.removeExercise(nameIn(before, body.exerciseId), titleOf(body.sessionId))
    case 'reorder':
      return c.reordered(titleOf(body.sessionId))
    case 'dose':
      return c.dose(nameIn(before, body.exerciseId))
    case 'add-session': {
      const fresh = after.sessions.find((x) => !before.sessions.some((y) => y.id === x.id))
      return fresh ? c.addActivity(sessionTitle(fresh), fresh.day) : null
    }
    case 'add-activity':
      return c.addActivity(ownName(body.kind === 'other' ? body.name : null) ?? String(body.kind).replace(/-/g, ' '), Number(body.day) as Weekday)
    case 'remove':
      return c.removed(titleOf(body.sessionId))
    case 'move':
      return after.sessions === before.sessions ? null : body.scope === 'week' ? c.movedWeek(titleOf(body.sessionId), Number(body.day) as Weekday) : c.moved(titleOf(body.sessionId), Number(body.day) as Weekday)
    case 'rebuild-day':
      return c.newDay(titleOf(body.sessionId))
    case 'rebuild-week':
      return c.newWeek
    case 'programme':
      return c.programme(Number(body.weeks))
    case 'programme-stop':
      return c.programmeStop
    case 'run':
      if (!after.run) return before.run && !runStatus(before, before.run).finished ? RUN_COPY.changedStop : null
      return before.run && before.run.distance === after.run.distance ? RUN_COPY.changedEdit(goalText(after.run)) : RUN_COPY.changedSet(goalText(after.run))
    default:
      return null
  }
}

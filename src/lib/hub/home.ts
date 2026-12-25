/**
 * The member hub's home screen, built in one go (server-only): their access,
 * today's products from their guide (ticked off as they go), the guide itself,
 * check-ins, this week's tips, the training plan's next session, their member
 * prices and their orders. Each part is only what's switched on and theirs.
 */
import type { UserRecord } from '@/lib/db/users'
import { kvGet, kvSet } from '@/lib/db/kv'
import type { StackGuide } from '@/lib/guide/build'
import { spokenClock } from '@/lib/routine/ring'
import { minutesFor } from '@/lib/routine'
import { dayOn, varies } from '@/lib/routine/week'
import type { PourAnchor, SwapGroup } from '@/lib/catalogue/types'
import { pickTips } from '@/lib/tips/pick'
import { hubAccess, isOpen } from './access'
import type { Session, TrainingPlan } from '@/lib/training/types'
import type { HubHome, TodayItem } from './home-types'

type Who = Pick<UserRecord, 'id' | 'email' | 'name'>

const ymd = (d: Date) => d.toISOString().slice(0, 10)
/** Monday of the week, for the weekly tips. */
function weekKey(d: Date): string {
  const x = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()))
  x.setUTCDate(x.getUTCDate() - ((x.getUTCDay() + 6) % 7))
  return ymd(x)
}

/* ── Today's ticks ──────────────────────────────────────────────────────── */

interface Ticks {
  date: string
  done: string[]
}
const ticksKey = (userId: string) => `hub-today:${userId}`

export async function getTicks(userId: string, today: string): Promise<string[]> {
  const t = await kvGet<Ticks>(ticksKey(userId))
  return t && t.date === today ? t.done : []
}

export async function setTick(userId: string, today: string, productId: string, done: boolean): Promise<string[]> {
  const current = await getTicks(userId, today)
  const next = done ? [...new Set([...current, productId])] : current.filter((id) => id !== productId)
  await kvSet<Ticks>(ticksKey(userId), { date: today, done: next })
  return next
}

/** Today's products from the guide: timed ones in order, then the rest; training-day ones only on training days. */
export function todayFrom(guide: StackGuide, now: Date, done: readonly string[]): TodayItem[] {
  const weekday = (now.getUTCDay() + 6) % 7
  const training = guide.routine.day.trainWeekdays
  // When their times aren't the same every day, today's are placed on today's day.
  const today = varies(guide.routine.day) ? dayOn(guide.routine.day, weekday) : null
  const items: TodayItem[] = []
  for (const moment of guide.routine.moments) {
    for (const i of moment.items) {
      if (i.days === 'training-days' && training?.length && !training.includes(weekday)) continue
      const minutes = today && i.minutes !== null ? minutesFor(i.anchor, today) : i.minutes
      items.push({
        productId: i.productId,
        title: i.title,
        imageUrl: guide.products?.find((p) => p.id === i.productId)?.imageUrl ?? null,
        time: minutes === null ? null : spokenClock(minutes),
        minutes,
        moment: i.moment,
        amount: i.amount,
        done: done.includes(i.productId),
      })
    }
  }
  if (!today) return items
  // A later start can't reorder a day, but keep the timed ones in the order of today's day all the same.
  const fromWake = (m: number | null) => (m === null ? Infinity : (m - today.wake + 1440) % 1440)
  return items.map((item, n) => ({ item, n })).sort((a, b) => fromWake(a.item.minutes) - fromWake(b.item.minutes) || a.n - b.n).map((x) => x.item)
}

/** Their guide, the plan's or their latest order's, while their hub is open. */
export async function openGuide(user: Pick<UserRecord, 'id' | 'email'>, now = new Date()): Promise<StackGuide | null> {
  const [{ getSubscription }, { listPaidOrdersFor }, { ordersWho }, { getGuide }] = await Promise.all([
    import('@/lib/db/hub-data'),
    import('@/lib/orders/repo'),
    import('./email-proof'),
    import('@/lib/guide/store'),
  ])
  if (!isOpen(await hubAccess(user, now))) return null
  const token = (await getSubscription(user.id))?.guideToken ?? (await listPaidOrdersFor(await ordersWho(user), '1970-01-01T00:00:00.000Z', 20)).find((o) => o.guideToken)?.guideToken ?? null
  return token ? getGuide(token) : null
}

/** What's on today's day to take, for the morning reminder: each one's short name and its time or moment. */
export async function takeToday(user: Pick<UserRecord, 'id' | 'email'>, now = new Date()): Promise<{ name: string; when: string }[]> {
  const guide = await openGuide(user, now)
  if (!guide) return []
  const [{ getResolvedCatalogue }, { shortNameOf }] = await Promise.all([import('@/lib/catalogue/resolve'), import('@/lib/catalogue/short-name')])
  const { products } = await getResolvedCatalogue()
  return todayFrom(guide, now, []).map((i) => {
    const p = products.find((x) => x.id === i.productId)
    return { name: p ? shortNameOf(p) : i.title, when: i.time ?? i.moment.charAt(0).toLowerCase() + i.moment.slice(1) }
  })
}

/** What a strength session starts with: last time's best set, and what to aim for. */
async function firstOf(plan: TrainingPlan, s: Session, today: string): Promise<NonNullable<HubHome['todaySession']>['first']> {
  if (s.type !== 'strength' || !s.exercises.length) return null
  const [{ exerciseOf }, { lastTime, nextStep }] = await Promise.all([import('@/lib/training/library'), import('@/lib/training/progress')])
  const p = s.exercises[0]
  const ex = exerciseOf(p)
  if (!ex) return null
  const last = lastTime(plan, p.id, today)
  const step = nextStep(p, last, last ? (plan.felt?.[p.id]?.find((f) => f.on === last.on)?.felt ?? null) : null)
  return {
    name: ex.name,
    last: last?.weightKg && last.reps ? `${last.weightKg} kg for ${last.reps}` : null,
    next: step?.kind === 'weight' ? `${step.kg} kg` : null,
  }
}

/* ── Seen tips ──────────────────────────────────────────────────────────── */

interface SeenTips {
  week: string
  ids: string[]
  seen: string[]
}

/* ── The whole home ─────────────────────────────────────────────────────── */

export async function hubHome(user: Who, now = new Date()): Promise<HubHome> {
  const [{ getOfferSettings }, { getSubscription }, { listPaidOrdersFor }] = await Promise.all([
    import('@/lib/offer/store'),
    import('@/lib/db/hub-data'),
    import('@/lib/orders/repo'),
  ])
  const [settings, access, sub] = await Promise.all([getOfferSettings(), hubAccess(user, now), getSubscription(user.id)])
  const open = isOpen(access)
  const services = { training: settings.services.training, deals: settings.services.deals, checkIns: settings.services.checkIns }
  const orders = await listPaidOrdersFor(await (await import('./email-proof')).ordersWho(user), '1970-01-01T00:00:00.000Z', 20)

  // Their guide: the plan's, or their latest order's.
  const { getGuide } = await import('@/lib/guide/store')
  const token = sub?.guideToken ?? orders.find((o) => o.guideToken)?.guideToken ?? null
  const guide = token ? await getGuide(token) : null

  const kindOf = new Map<string, string>()
  if (guide) {
    const { getResolvedCatalogue } = await import('@/lib/catalogue/resolve')
    for (const p of (await getResolvedCatalogue()).products) kindOf.set(p.id, p.swapGroup)
  }
  const today = ymd(now)
  const { arrangeToday, getMyToday } = await import('./my-today')
  const [done, my] = open ? await Promise.all([getTicks(user.id, today), getMyToday(user.id)]) : [[], null]
  const { getHubStart } = await import('@/lib/hub-plan/server')
  const start = guide ? null : await getHubStart(user.id)
  // What they've told us to call them, before what the quiz was told.
  const firstName = (user.name ? user.name.trim().split(/\s+/)[0] : null) || guide?.firstName || start?.seed.firstName || null

  // Check-ins on that guide.
  let checkIn: HubHome['checkIn'] = null
  if (guide && services.checkIns) {
    const { getCheckIns } = await import('@/lib/checkin/store')
    const r = await getCheckIns(guide.token)
    if (r) checkIn = { token: r.token, nextDue: r.stopped ? null : r.nextDue, due: !r.stopped && r.nextDue <= today, answered: r.answers.length, stopped: r.stopped }
  }

  // This week's tips, fitted to their box, their day and whether they train.
  let tips: HubHome['tips'] = []
  if (guide && open) {
    const { getResolvedCatalogue } = await import('@/lib/catalogue/resolve')
    const { products } = await getResolvedCatalogue()
    const kinds = guide.products.map((p) => products.find((x) => x.id === p.id)?.swapGroup).filter((k): k is SwapGroup => Boolean(k))
    const moments = guide.routine.items.map((i) => i.anchor as PourAnchor)
    const trains = Boolean(guide.routine.day.trainDays || guide.routine.day.trainWeekdays?.length)
    const key = `hub-tips:${user.id}`
    const week = weekKey(now)
    const had = await kvGet<SeenTips>(key)
    if (had && had.week === week) {
      const { TIPS } = await import('@/lib/tips/library')
      tips = had.ids.map((id) => TIPS.find((t) => t.id === id)).filter((t): t is NonNullable<typeof t> => Boolean(t))
    } else {
      const picked = pickTips({ kinds, moments, trains }, week, had?.seen ?? [], user.id)
      tips = picked.tips
      await kvSet<SeenTips>(key, { week, ids: picked.tips.map((t) => t.id), seen: picked.seen })
    }
  }

  // The training plan's next session.
  let training: HubHome['training'] = null
  let todaySession: HubHome['todaySession'] = null
  if (services.training && open) {
    const { getTraining } = await import('@/lib/training/store')
    const { rollWeek, weekdayOf } = await Promise.all([import('@/lib/training/edit'), import('@/lib/training/generate')]).then(([e, g]) => ({ rollWeek: e.rollWeek, weekdayOf: g.weekdayOf }))
    const { nextSession, progressOf, sessionSummary, sessionTitle } = await import('@/lib/training/view')
    const rec = await getTraining(user.id)
    const plan = rec.plan ? rollWeek(rec.plan, now) : null
    const next = plan ? nextSession(plan, weekdayOf(now)) : null
    const p = plan ? progressOf(plan) : { done: 0, planned: 0 }
    // Today's session, at their training time: the next not done, or the one they've done.
    const { coachingOn } = await import('@/lib/offer/settings')
    const onToday = plan ? plan.sessions.filter((x) => x.day === weekdayOf(now) && !x.skipped) : []
    const todays = onToday.find((x) => !x.done) ?? onToday[0] ?? null
    if (plan && todays) {
      const { sessionLength } = await import('@/lib/training/view')
      todaySession = {
        id: todays.id,
        title: sessionTitle(todays),
        time: plan.prefs.trainAt != null ? spokenClock(plan.prefs.trainAt) : null,
        minutes: sessionLength(todays),
        workout: todays.type === 'strength' && coachingOn(settings, 'coaching'),
        done: todays.done,
        first: await firstOf(plan, todays, today),
      }
    }
    training = {
      hasPlan: Boolean(plan),
      next: next ? { title: sessionTitle(next), day: next.day, summary: sessionSummary(next, plan?.prefs) } : null,
      done: p.done,
      planned: p.planned,
      week: plan ? plan.sessions.map((x) => ({ day: x.day, done: x.done })) : [],
    }
  }

  // Member prices, in short.
  let deals: HubHome['deals'] = null
  if (services.deals && open) {
    const { dealsFor } = await import('@/lib/deals/server')
    const { DEALS_COPY } = await import('@/lib/deals/copy')
    const d = await dealsFor(user, now)
    const openDeals = d.deals.filter((x) => x.state === 'open')
    const upcoming = d.deals.filter((x) => x.state === 'upcoming')
    deals = {
      open: openDeals.length,
      upcoming: upcoming.length,
      next: upcoming[0] ? { short: upcoming[0].short, line: DEALS_COPY.dealLine(upcoming[0].quote), opensInDays: upcoming[0].opensInDays } : null,
      best: openDeals[0] ? { short: openDeals[0].short, line: DEALS_COPY.dealLine(openDeals[0].quote), total: openDeals[0].quote.total } : null,
    }
  }

  // Ask your trainer, in short.
  let trainer: HubHome['trainer'] = null
  const { trainerLive } = await import('@/lib/offer/settings')
  if (trainerLive(settings) && open) {
    const { ensureWelcome, getThread, unreadForMember } = await import('@/lib/trainer/store')
    // The trainer's welcome, once, as the hub opens (coaching tools on).
    const { coachingOn } = await import('@/lib/offer/settings')
    if (coachingOn(settings, 'coaching')) await ensureWelcome({ userId: user.id, email: user.email, firstName }, settings.trainer.welcome, now)
    const thread = await getThread(user.id)
    const last = thread?.messages[thread.messages.length - 1] ?? null
    trainer = {
      name: settings.trainer.name,
      role: settings.trainer.role,
      photoUrl: settings.trainer.photoUrl,
      replyHours: settings.trainer.replyHours,
      unread: unreadForMember(thread),
      waiting: Boolean(thread?.waiting),
      last: last ? { from: last.from, text: last.text.slice(0, 160), at: last.at } : null,
    }
  }

  const { emailProven } = await import('./email-proof')
  const { hasRealEmail } = await import('@/lib/db/users')
  const { isSampleEmail } = await import('@/lib/samples/domain')
  const confirmEmail = hasRealEmail(user.email) && !isSampleEmail(user.email) && !(await emailProven(user)) ? user.email : null

  // Seen this week, for the founders' numbers.
  await kvSet(`hub-seen:${user.id}`, { at: now.toISOString() })

  // The hub on its own: their membership, or an offer to join once theirs has closed.
  const { memberHubPlanView } = await import('@/lib/hub-plan/server')
  const membership = await memberHubPlanView(user.id, now)
  const boxRunning = Boolean(sub && sub.status !== 'cancelled')
  // What they have, plainly: the plan and the orders (`summary`).
  const { planSummary, orderSummary } = await import('./summary')
  const catalogue = (await (await import('@/lib/catalogue/resolve')).getResolvedCatalogue()).products
  const { hubOnSale } = await import('@/lib/offer/settings')
  const joinOffer = hubOnSale(settings) && !open && !boxRunning && !membership ? { monthly: settings.hubPrice.monthly } : null

  // About how much of each they have left, from when they last bought it.
  const { frequencyFor, runOutDays, variantFor } = await import('@/lib/deals/engine')
  const trainDays = orders.find((o) => o.guideSeed?.day)?.guideSeed?.day.trainDays ?? null
  const leftOf = (id: string): number | null => {
    const product = catalogue.find((p) => p.id === id)
    const order = orders.find((o) => o.lines.some((l) => l.productId === id && l.bonus !== true))
    const line = order?.lines.find((l) => l.productId === id && l.bonus !== true)
    const variant = product && line ? variantFor(product, line.variantTitle) : null
    if (!product || !order || !line || !variant) return null
    const lasts = runOutDays(product, variant, line.quantity, trainDays ? { trainingFrequency: frequencyFor(trainDays) } : null)
    return lasts.estimated ? null : Math.max(0, Math.round(lasts.days - (now.getTime() - Date.parse(order.createdAt)) / 86_400_000))
  }

  // "Set up your hub": anything to set up, and not been through it yet.
  const { needsSetup } = await import('./welcome')
  const { welcomeDone } = await import('./welcome-store')
  const welcome = { due: needsSetup({ open, training: training ? { allowed: true, hasPlan: training.hasPlan } : null }) && !(await welcomeDone(user.id)) }

  return {
    access,
    firstName,
    services,
    today: my ? { date: today, ...arrangeToday(guide ? todayFrom(guide, now, done) : [], my, done) } : null,
    guide: guide
      ? {
          token: guide.token,
          stackName: guide.stackName,
          day: {
            wake: guide.routine.day.wake,
            bed: guide.routine.day.bed,
            trainAt: guide.routine.day.trainAt,
            trainWeekdays: guide.routine.day.trainWeekdays,
            assumed: guide.routine.day.assumed,
            pattern: guide.routine.day.pattern ?? 'same',
            week: guide.routine.day.week ?? null,
          },
          products: guide.products.map((p) => ({
            id: p.id,
            kind: kindOf.get(p.id) ?? null,
            short: p.short,
            title: p.title,
            type: p.type,
            imageUrl: p.imageUrl,
            time: p.time,
            moment: p.moment,
            daysLabel: p.daysLabel,
            amount: p.amount,
            serving: p.serving,
            daysLeft: leftOf(p.id),
            claims: p.claims.map((c) => ({ text: c.wording, condition: c.condition ?? null })),
            warnings: p.warnings,
          })),
        }
      : null,
    checkIn,
    tips,
    training,
    trainer,
    deals,
    orders: orders.slice(0, 10).map((o) => orderSummary(o, catalogue)),
    plan: planSummary(sub, catalogue, now),
    confirmEmail,
    membership,
    joinOffer,
    welcome,
    todaySession,
  }
}

/**
 * Members' reminders: their own phones, and what they've asked to hear about.
 *
 * Everything is off until they turn it on, one switch each. Kept as one
 * document per member, apart from the founders' list, so an order alert can
 * never reach a member and a member's reminder can never reach a founder.
 *
 * Signed with the same key pair as the founders' alerts (`keys`). Server-only.
 */
import { kvDelete, kvGet, kvListPrefix, kvSet } from '@/lib/db/kv'
import { deviceIdFor, parseSubscription, type BrowserSubscription } from './devices'
import { getVapidKeys } from './keys'
import { pushTo, type PushMessage } from './send'

export interface ReminderChoices {
  /** In the morning: what's on their day to take, and when. */
  take: boolean
  /** The morning of a day with a session still to do. */
  training: boolean
  /** Their trainer has answered or changed something. */
  replies: boolean
}

export interface MemberPush {
  devices: { id: string; endpoint: string; p256dh: string; auth: string; addedAt: string }[]
  choices: ReminderChoices
  /** The last day a training reminder went, so there's one a day at most. */
  lastTraining: string | null
  /** The same, for what to take. */
  lastTake: string | null
}

export const NOTHING_ON: ReminderChoices = { take: false, training: false, replies: false }
/** A phone, a tablet, a laptop or two; the oldest goes when there are more. */
const MAX_DEVICES = 5
const PREFIX = 'member-push:'
const key = (userId: string) => `${PREFIX}${userId}`

export async function getMemberPush(userId: string): Promise<MemberPush> {
  const had = await kvGet<MemberPush>(key(userId))
  return { devices: had?.devices ?? [], choices: { ...NOTHING_ON, ...(had?.choices ?? {}) }, lastTraining: had?.lastTraining ?? null, lastTake: had?.lastTake ?? null }
}
const save = (userId: string, p: MemberPush) => kvSet<MemberPush>(key(userId), p)
export const deleteMemberPush = (userId: string) => kvDelete(key(userId))

/*
  The address comes from whoever is signed in, and we post to it, so only the
  browsers' own push services are taken: Google's, Apple's, Mozilla's and
  Microsoft's.
*/
const SERVICES = [/^fcm\.googleapis\.com$/, /(^|\.)push\.apple\.com$/, /(^|\.)push\.services\.mozilla\.com$/, /(^|\.)notify\.windows\.com$/]

export function memberSubscription(raw: unknown): BrowserSubscription | null {
  const sub = parseSubscription(raw)
  if (!sub) return null
  const url = new URL(sub.endpoint)
  return !url.port && !url.username && SERVICES.some((s) => s.test(url.hostname)) ? sub : null
}

export async function addMemberDevice(userId: string, sub: BrowserSubscription, now = new Date()): Promise<MemberPush> {
  const p = await getMemberPush(userId)
  const device = { id: deviceIdFor(sub.endpoint), endpoint: sub.endpoint, p256dh: sub.keys.p256dh, auth: sub.keys.auth, addedAt: now.toISOString() }
  const next = { ...p, devices: [...p.devices.filter((d) => d.id !== device.id), device].slice(-MAX_DEVICES) }
  await save(userId, next)
  return next
}

/** This phone stops; with no phones left, nothing's on. */
export async function removeMemberDevice(userId: string, id: string): Promise<MemberPush> {
  const p = await getMemberPush(userId)
  const devices = p.devices.filter((d) => d.id !== id)
  const next = { ...p, devices, choices: devices.length ? p.choices : NOTHING_ON }
  await save(userId, next)
  return next
}

export async function setReminderChoices(userId: string, patch: Partial<Record<keyof ReminderChoices, unknown>>): Promise<MemberPush> {
  const p = await getMemberPush(userId)
  const choices = { ...p.choices }
  for (const k of Object.keys(NOTHING_ON) as (keyof ReminderChoices)[]) if (typeof patch[k] === 'boolean') choices[k] = patch[k]
  const next = { ...p, choices }
  await save(userId, next)
  return next
}

/** To every phone of theirs; ones that have gone are taken off. How many it reached. Never throws. */
export async function sendToMember(userId: string, message: PushMessage): Promise<number> {
  try {
    const keys = await getVapidKeys()
    const { devices } = await getMemberPush(userId)
    if (!keys || !devices.length) return 0
    const gone: string[] = []
    let sent = 0
    await Promise.all(
      devices.map(async (d) => {
        const r = await pushTo(d, message, keys)
        if (r.ok) sent++
        else if (r.gone) gone.push(d.id)
        else console.error('[push] a member’s reminder was refused:', r.error)
      }),
    )
    for (const id of gone) await removeMemberDevice(userId, id)
    return sent
  } catch (err) {
    console.error('[push] a member’s reminder failed:', err)
    return 0
  }
}

/** "Jack has replied", while they've asked to hear. Never what was said: it lands on a lock screen. */
export async function tellMemberOfReply(userId: string): Promise<void> {
  const run = async () => {
    try {
      if (!(await getMemberPush(userId)).choices.replies) return
      const [{ getOfferSettings }, { REMINDER_COPY: R }] = await Promise.all([import('@/lib/offer/store'), import('./member-copy')])
      const name = (await getOfferSettings()).trainer.name.trim()
      if (name) await sendToMember(userId, { title: R.replyTitle(name), body: R.replyBody, url: '/myhub/trainer', tag: 'trainer-reply' })
    } catch (err) {
      console.error('[push] reply reminder failed:', err)
    }
  }
  try {
    const { after } = await import('next/server')
    after(run)
  } catch {
    await run()
  }
}

/** The morning's training reminders: whoever asked, with a session still to do today and their hub open. One a day. */
export async function sendTrainingReminders(now = new Date()): Promise<{ sent: number }> {
  const out = { sent: 0 }
  const { getOfferSettings } = await import('@/lib/offer/store')
  if (!(await getOfferSettings()).services.training) return out
  const [{ getTraining }, { getUserById }, { trainingAccess }, { todaysSessions }, { sessionLength, sessionTitle }, { spokenClock }, { REMINDER_COPY: R }] = await Promise.all([
    import('@/lib/training/store'),
    import('@/lib/db/users'),
    import('@/lib/training/access'),
    import('@/lib/training/emails'),
    import('@/lib/training/view'),
    import('@/lib/routine/ring'),
    import('./member-copy'),
  ])
  const today = now.toISOString().slice(0, 10)
  for (const { key: k, value } of await kvListPrefix<MemberPush>(PREFIX, 10_000)) {
    if (!value.choices?.training || !value.devices?.length || value.lastTraining === today) continue
    const userId = k.slice(PREFIX.length)
    try {
      const plan = (await getTraining(userId)).plan
      const user = plan && (await getUserById(userId))
      if (!plan || !user || !(await trainingAccess(user, now)).allowed) continue
      const sessions = todaysSessions(plan, now).filter((s) => !s.skipped)
      if (!sessions.length) continue
      const [first, ...rest] = sessions
      const at = plan.prefs.trainAt != null ? spokenClock(plan.prefs.trainAt) : null
      // Marked before it goes, so a run that's repeated never sends twice.
      await save(userId, { ...(await getMemberPush(userId)), lastTraining: today })
      const n = await sendToMember(userId, {
        title: R.trainingTitle(sessionTitle(first)),
        body: [R.trainingBody(at, sessionLength(first)), rest.length ? R.trainingAlso(rest.map(sessionTitle).join(', ')) : ''].filter(Boolean).join(' '),
        url: '/myhub/training',
        tag: `training-${today}`,
      })
      if (n) out.sent++
    } catch (err) {
      console.error('[push] one member’s training reminder failed:', err)
    }
  }
  return out
}

/** The morning's list of what to take: whoever asked, with their hub open and something on today's day. One a day. */
export async function sendTakeReminders(now = new Date()): Promise<{ sent: number }> {
  const out = { sent: 0 }
  const [{ getUserById }, { takeToday }, { REMINDER_COPY: R }] = await Promise.all([import('@/lib/db/users'), import('@/lib/hub/home'), import('./member-copy')])
  const today = now.toISOString().slice(0, 10)
  for (const { key: k, value } of await kvListPrefix<MemberPush>(PREFIX, 10_000)) {
    if (!value.choices?.take || !value.devices?.length || value.lastTake === today) continue
    const userId = k.slice(PREFIX.length)
    try {
      const user = await getUserById(userId)
      const items = user ? await takeToday(user, now) : []
      if (!items.length) continue
      // Marked before it goes, so a run that's repeated never sends twice.
      await save(userId, { ...(await getMemberPush(userId)), lastTake: today })
      const n = await sendToMember(userId, { title: R.takeTitle(items.length), body: R.takeBody(items), url: '/myhub', tag: `take-${today}` })
      if (n) out.sent++
    } catch (err) {
      console.error('[push] one member’s reminder of what to take failed:', err)
    }
  }
  return out
}

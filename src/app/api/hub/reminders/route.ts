import { NextResponse } from 'next/server'
import { getHubUser } from '@/lib/auth/session'
import { getOfferSettings } from '@/lib/offer/store'
import type { UserRecord } from '@/lib/db/users'
import { openGuide } from '@/lib/hub/home'
import { trainerLive } from '@/lib/offer/settings'
import { deviceIdFor } from '@/lib/push/devices'
import { ensureVapidKeys } from '@/lib/push/keys'
import { REMINDER_COPY } from '@/lib/push/member-copy'
import { addMemberDevice, getMemberPush, memberSubscription, removeMemberDevice, sendToMember, setReminderChoices, type MemberPush } from '@/lib/push/members'

/**
 * A member's own reminders.
 *
 * GET  → what's on, which phones, and what there is to choose.
 * POST { action, … }:
 *   prepare  → { publicKey }
 *   on       { subscription, choices } → this phone joins, with what they chose
 *   choose   { choices } → what they hear about
 *   off      { endpoint } → this phone stops
 *   test     → one to every phone of theirs
 *
 * Phones are given back as hashes of their address, never the address.
 */
export const dynamic = 'force-dynamic'

async function view(user: Pick<UserRecord, 'id' | 'email'>, p: MemberPush) {
  const [settings, guide] = await Promise.all([getOfferSettings(), openGuide(user)])
  return { devices: p.devices.map((d) => d.id), choices: p.choices, trainer: trainerLive(settings) ? settings.trainer.name.trim() : null, training: settings.services.training, take: guide !== null }
}

export async function GET() {
  const user = await getHubUser()
  if (!user) return NextResponse.json({ error: 'Not signed in' }, { status: 401 })
  return NextResponse.json(await view(user, await getMemberPush(user.id)))
}

export async function POST(req: Request) {
  const user = await getHubUser()
  if (!user) return NextResponse.json({ error: 'Not signed in' }, { status: 401 })
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null
  const choices = body?.choices && typeof body.choices === 'object' ? (body.choices as Record<string, unknown>) : {}
  switch (body?.action) {
    case 'prepare':
      return NextResponse.json({ publicKey: (await ensureVapidKeys()).publicKey })
    case 'on': {
      const sub = memberSubscription(body.subscription)
      if (!sub) return NextResponse.json({ error: 'That isn’t a phone we can send to' }, { status: 400 })
      await addMemberDevice(user.id, sub)
      return NextResponse.json(await view(user, await setReminderChoices(user.id, choices)))
    }
    case 'choose':
      return NextResponse.json(await view(user, await setReminderChoices(user.id, choices)))
    case 'off':
      if (typeof body.endpoint !== 'string') return NextResponse.json({ error: 'Which phone?' }, { status: 400 })
      return NextResponse.json(await view(user, await removeMemberDevice(user.id, deviceIdFor(body.endpoint))))
    case 'test': {
      const sent = await sendToMember(user.id, { title: REMINDER_COPY.testTitle, body: REMINDER_COPY.testBody, url: '/myhub', tag: 'test' })
      return sent ? NextResponse.json({ ok: true }) : NextResponse.json({ error: 'It didn’t go through' }, { status: 502 })
    }
    default:
      return NextResponse.json({ error: 'prepare, on, choose, off or test' }, { status: 400 })
  }
}

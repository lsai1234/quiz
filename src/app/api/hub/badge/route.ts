import { NextResponse } from 'next/server'
import { getHubUser } from '@/lib/auth/session'
import { getOfferSettings } from '@/lib/offer/store'
import { trainerLive } from '@/lib/offer/settings'
import { getThread, unreadForMember } from '@/lib/trainer/store'

/**
 * GET /api/hub/badge → { trainer }: how many of the trainer's answers this
 * member hasn't read, for the dot on the hub's tabs. Nothing is marked read.
 */
export const dynamic = 'force-dynamic'

export async function GET() {
  const user = await getHubUser()
  if (!user) return NextResponse.json({ trainer: 0 })
  if (!trainerLive(await getOfferSettings())) return NextResponse.json({ trainer: 0 })
  return NextResponse.json({ trainer: unreadForMember(await getThread(user.id)) })
}

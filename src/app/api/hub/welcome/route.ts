import { NextResponse } from 'next/server'
import { getHubUser } from '@/lib/auth/session'

export const dynamic = 'force-dynamic'

/**
 * GET  /api/hub/welcome                          → { done }
 * POST /api/hub/welcome  { how: 'finished' | 'dismissed' } → { done: true }
 *
 * "Set up your hub": whether they've been through it (or said they'd do it
 * themselves), so the hub's home stops offering it. Nothing else is stored
 * here: each step saves through its own route (the day, training).
 */
export async function GET() {
  const user = await getHubUser()
  if (!user) return NextResponse.json({ error: 'Not signed in' }, { status: 401 })
  const { welcomeDone } = await import('@/lib/hub/welcome-store')
  return NextResponse.json({ done: await welcomeDone(user.id) }, { headers: { 'cache-control': 'no-store' } })
}

export async function POST(req: Request) {
  const user = await getHubUser()
  if (!user) return NextResponse.json({ error: 'Not signed in' }, { status: 401 })
  const body = (await req.json().catch(() => null)) as { how?: unknown } | null
  const how = body?.how === 'dismissed' ? 'dismissed' : body?.how === 'finished' ? 'finished' : null
  if (!how) return NextResponse.json({ error: 'Say how: finished or dismissed.' }, { status: 400 })
  const { markWelcomeDone } = await import('@/lib/hub/welcome-store')
  await markWelcomeDone(user.id, how)
  return NextResponse.json({ done: true })
}

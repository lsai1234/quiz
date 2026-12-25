import { NextResponse } from 'next/server'
import { getHubUser } from '@/lib/auth/session'
import { hubAccess, isOpen } from '@/lib/hub/access'
import { changeMyToday, getMyToday, saveMyToday, type TodayChange } from '@/lib/hub/my-today'
import { setTick } from '@/lib/hub/home'

/**
 * POST /api/hub/today { productId, done } → { done: string[] }
 *
 * Tick a product off today's list (or untick it). Kept for the day only:
 * tomorrow starts clean.
 *
 * POST { action: 'add' | 'remove' | 'arrange', … } → { mine, order, hidden }
 *
 * Something of their own on the list, or its order and what's hidden (`lib/hub/my-today`).
 */
export const dynamic = 'force-dynamic'

export async function POST(req: Request) {
  const user = await getHubUser()
  if (!user) return NextResponse.json({ error: 'Not signed in' }, { status: 401 })
  if (!isOpen(await hubAccess(user))) return NextResponse.json({ error: 'Not open' }, { status: 403 })
  let body: { action?: unknown; productId?: unknown; done?: unknown }
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 })
  }
  if (body.action !== undefined) {
    const next = changeMyToday(await getMyToday(user.id), body as TodayChange)
    if (!next) return NextResponse.json({ error: 'That can’t be changed' }, { status: 400 })
    await saveMyToday(user.id, next)
    return NextResponse.json(next)
  }
  if (typeof body.productId !== 'string' || body.productId.length > 80 || typeof body.done !== 'boolean') {
    return NextResponse.json({ error: 'Which product?' }, { status: 400 })
  }
  const today = new Date().toISOString().slice(0, 10)
  return NextResponse.json({ done: await setTick(user.id, today, body.productId, body.done) })
}

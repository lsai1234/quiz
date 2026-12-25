import { NextResponse } from 'next/server'
import { requestSignInCode, signInWithCode } from '@/lib/auth/code'
import { startHubSession } from '@/lib/auth/session'
import { rateLimiter } from '@/lib/consult/ai/guard'
import { toPublicUser } from '@/lib/db/users'
import { emailForConfirmation, maskEmail } from '@/lib/orders/confirmation'

/**
 * Signing in with a code (`lib/auth/code`), for an address or for an order.
 *
 * GET  ?order= | ?session_id=      → { to }: the order's address, masked, or null
 * POST { email } | { order } | { session_id }          → { sent: true } always
 * POST { …the same, code, name? }  → { user } and the session cookie, or 400 { reason }
 *
 * An order's own page knows its order but never shows the address in full, so
 * the order's id stands for it here too. What can be read by that id is what
 * the confirmation page already shows, and the code goes only to the inbox.
 */
export const dynamic = 'force-dynamic'

const busy = rateLimiter(60, 60_000)

const text = (v: unknown, max: number) => (typeof v === 'string' && v.length <= max ? v.trim() : '')

async function addressOf(from: { email?: unknown; order?: unknown; session_id?: unknown }): Promise<string | null> {
  const email = text(from.email, 200)
  if (email) return email
  const mockOrderId = text(from.order, 120) || null
  const sessionId = text(from.session_id, 300) || null
  return mockOrderId || sessionId ? emailForConfirmation({ sessionId, mockOrderId }) : null
}

export async function GET(req: Request) {
  if (busy()) return NextResponse.json({ error: 'Busy, try again in a minute' }, { status: 429 })
  const q = new URL(req.url).searchParams
  const to = maskEmail(await addressOf({ order: q.get('order'), session_id: q.get('session_id') }))
  return NextResponse.json({ to }, { headers: { 'Cache-Control': 'no-store' } })
}

export async function POST(req: Request) {
  if (busy()) return NextResponse.json({ error: 'Busy, try again in a minute' }, { status: 429 })
  let body: { email?: unknown; order?: unknown; session_id?: unknown; code?: unknown; name?: unknown }
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 })
  }
  const address = await addressOf(body)
  if (!address || !/\S+@\S+\.\S+/.test(address)) return NextResponse.json({ error: 'Enter a valid email address' }, { status: 400 })

  if (body.code !== undefined) {
    const r = await signInWithCode(address, text(body.code, 12), { name: text(body.name, 60) || undefined })
    if (!r.ok) return NextResponse.json({ error: 'Code not accepted', reason: r.reason }, { status: 400 })
    await startHubSession(r.user.id)
    return NextResponse.json({ user: toPublicUser(r.user) })
  }

  const outcome = await requestSignInCode(address)
  if (outcome === 'unavailable') return NextResponse.json({ error: 'Codes aren’t switched on yet' }, { status: 503 })
  // Logged, never returned: which it was would say whether that address is a customer's.
  if (outcome !== 'sent') console.warn(`[auth] sign-in code not sent: ${outcome}`)
  return NextResponse.json({ sent: true })
}

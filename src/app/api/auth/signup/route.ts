import { NextResponse } from 'next/server'
import { createUser, getUserByEmail, toPublicUser } from '@/lib/db/users'
import { hashPassword, passwordProblem } from '@/lib/auth/password'
import { startHubSession } from '@/lib/auth/session'
import { proveWithKey } from '@/lib/hub/email-proof'
import { isFounderEmail } from '@/lib/hub/founder'

/**
 * POST /api/auth/signup
 * Body: { email, password, name?, key? } → { ok, user } | { error }
 * { later: true } instead of a password: at the monthly checkout, where they
 * choose one after paying (`/api/auth/set-password`) or sign in with a code.
 * Creates a customer account and signs it in (sets the hub_session cookie).
 */
export async function POST(req: Request) {
  let body: { email?: unknown; password?: unknown; name?: unknown; key?: unknown; later?: unknown }
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 })
  }

  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
  const password = typeof body.password === 'string' ? body.password : ''
  const name = typeof body.name === 'string' ? body.name : undefined

  if (!/\S+@\S+\.\S+/.test(email)) {
    return NextResponse.json({ error: 'Enter a valid email address' }, { status: 400 })
  }
  const later = body.later === true && !password
  const weak = later ? null : passwordProblem(password)
  if (weak) return NextResponse.json({ error: weak }, { status: 400 })
  // A founder's address already has a way in (`lib/hub/founder`), so nobody else can claim it here.
  if (isFounderEmail(email) || (await getUserByEmail(email))) {
    return NextResponse.json(
      { error: 'An account with that email already exists — sign in instead' },
      { status: 409 },
    )
  }

  const user = await createUser({ email, name, passwordHash: later ? null : hashPassword(password) })
  // Opened from one of our emails to this address: it's theirs, so their orders join now.
  await proveWithKey(user, body.key)
  await startHubSession(user.id)
  return NextResponse.json({ ok: true, user: toPublicUser(user) })
}

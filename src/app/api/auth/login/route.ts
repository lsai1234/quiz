import { NextResponse } from 'next/server'
import { getUserByEmail, toPublicUser } from '@/lib/db/users'
import { verifyPassword } from '@/lib/auth/password'
import { startHubSession } from '@/lib/auth/session'
import { proveWithKey } from '@/lib/hub/email-proof'
import { founderHubUser, isFounderEmail } from '@/lib/hub/founder'
import { loginAllowed, recordFailure, recordSuccess } from '@/lib/portal/rate-limit'
import { requestMetadata } from '@/lib/legal/consent'

/**
 * POST /api/auth/login
 * Body: { email, password, key? } → { ok, user } | { error }
 * Verifies credentials and sets the hub_session cookie.
 *
 * A founder login works here too, and opens that founder's own member hub
 * (`lib/hub/founder`). A founder's address has the Founders Hub's limit on
 * wrong guesses, so this isn't a way round it.
 */
export async function POST(req: Request) {
  let body: { email?: unknown; password?: unknown; key?: unknown }
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 })
  }

  const email = typeof body.email === 'string' ? body.email : ''
  const password = typeof body.password === 'string' ? body.password : ''

  const founder = isFounderEmail(email)
  const { ip } = requestMetadata(req)
  if (founder) {
    const gate = loginAllowed(ip, email)
    if (!gate.allowed) {
      return NextResponse.json(
        { error: `Too many attempts. Try again in ${Math.ceil(gate.retryAfterSeconds / 60)} minutes.` },
        { status: 429, headers: { 'Retry-After': String(gate.retryAfterSeconds) } },
      )
    }
    const theirs = await founderHubUser(email, password)
    if (theirs) {
      recordSuccess(ip, email)
      await startHubSession(theirs.id)
      return NextResponse.json({ ok: true, user: toPublicUser(theirs) })
    }
  }

  const user = email ? await getUserByEmail(email) : null
  // Generic error for wrong email / wrong password; the one exception is an
  // account with no password (Google, or not chosen yet), where "wrong password" would strand the member.
  if (!user || !verifyPassword(password, user.passwordHash)) {
    if (founder) recordFailure(ip, email)
    // A founder's account has no password of its own until they set one: their founder login is the way in.
    const hint =
      user && !user.passwordHash && !founder
        ? 'This account has no password yet. Sign in with a code, or the way you first joined.'
        : 'Incorrect email or password'
    return NextResponse.json({ error: hint }, { status: 401 })
  }

  await proveWithKey(user, body.key)
  await startHubSession(user.id)
  return NextResponse.json({ ok: true, user: toPublicUser(user) })
}

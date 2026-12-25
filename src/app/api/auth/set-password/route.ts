import { NextResponse } from 'next/server'
import { hashPassword, passwordProblem } from '@/lib/auth/password'
import { getHubUser } from '@/lib/auth/session'
import { setPassword } from '@/lib/db/users'

/**
 * POST /api/auth/set-password { password } → { ok } | { error }
 *
 * The first password on an account that has none: someone who paid before
 * choosing one, or who has only signed in with a code or Google. Changing one
 * that exists goes through the emailed link (`/api/auth/forgot-password`), so
 * an open session on a shared phone can't be used to lock its owner out.
 */
export const dynamic = 'force-dynamic'

export async function POST(req: Request) {
  const user = await getHubUser()
  if (!user) return NextResponse.json({ error: 'Not signed in' }, { status: 401 })
  if (user.passwordHash) return NextResponse.json({ error: 'You already have a password. Use “Forgotten your password?” to change it.' }, { status: 409 })
  const body = (await req.json().catch(() => ({}))) as { password?: unknown }
  const password = typeof body.password === 'string' ? body.password : ''
  const weak = passwordProblem(password)
  if (weak) return NextResponse.json({ error: weak }, { status: 400 })
  await setPassword(user.id, hashPassword(password))
  return NextResponse.json({ ok: true })
}

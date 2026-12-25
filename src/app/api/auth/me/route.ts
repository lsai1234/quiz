import { NextResponse } from 'next/server'
import { getHubUser } from '@/lib/auth/session'
import { toPublicUser } from '@/lib/db/users'
import { configuredProviders } from '@/lib/auth/providers'
import { canSendFromHub } from '@/lib/notify'

// Session lookups must never be cached.
export const dynamic = 'force-dynamic'

/**
 * GET /api/auth/me
 *   → { user: PublicUser | null, providers: {id,label}[], canResetPassword: boolean, needsPassword: boolean }
 *
 * The hub + checkout gate call this on load to restore the signed-in state and
 * to decide which OAuth buttons to show (only configured providers).
 *
 * `canResetPassword` follows the same principle: a "forgot password?" link on a
 * deployment with no email provider is a door with nothing behind it, and the
 * member who taps it goes off to watch an inbox that will never receive
 * anything. Configure a provider, get the link.
 */
export async function GET() {
  const user = await getHubUser()
  return NextResponse.json({
    user: user ? toPublicUser(user) : null,
    // Signed in without ever choosing one: offered it once they've paid, and on You.
    needsPassword: Boolean(user && !user.passwordHash),
    providers: configuredProviders(),
    canResetPassword: canSendFromHub(),
  })
}

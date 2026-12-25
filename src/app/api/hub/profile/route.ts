import { NextResponse } from 'next/server'
import { getHubUser } from '@/lib/auth/session'
import { setName, tidyName } from '@/lib/db/users'

/** POST { name }: what the member would like to be called. */
export const dynamic = 'force-dynamic'

export async function POST(req: Request) {
  const user = await getHubUser()
  if (!user) return NextResponse.json({ error: 'Sign in' }, { status: 401 })
  const body = (await req.json().catch(() => null)) as { name?: unknown } | null
  const name = tidyName(typeof body?.name === 'string' ? body.name : '')
  if (!name) return NextResponse.json({ error: 'What should we call you?' }, { status: 400 })
  await setName(user.id, name)
  return NextResponse.json({ name })
}

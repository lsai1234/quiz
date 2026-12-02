import { NextResponse } from 'next/server'
import { isPortalAuthed } from '@/lib/portal/guard'
import { getEmailGate, setEmailGate } from '@/lib/portal/store'
import { normaliseEmailGate } from '@/lib/experiments/email-gate'
import { compareEmailGate } from '@/lib/stack-emails/store'

/** How far back the comparison looks: the same window as the other quiz tests. */
const WINDOW_DAYS = 60

async function payload() {
  const since = new Date(Date.now() - WINDOW_DAYS * 24 * 60 * 60 * 1000).toISOString()
  return { settings: await getEmailGate(), windowDays: WINDOW_DAYS, comparison: await compareEmailGate(since) }
}

/**
 * The email test (Settings → The quiz): on or off, the share asked, and the two
 * groups side by side. Founder-only. A change takes effect on each visitor's
 * next page load: `/api/config` reads it on every call.
 */
export const dynamic = 'force-dynamic'

export async function GET() {
  if (!(await isPortalAuthed())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  return NextResponse.json(await payload())
}

export async function POST(req: Request) {
  if (!(await isPortalAuthed())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  let body: Record<string, unknown>
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'Invalid body' }, { status: 400 })
  }
  if (!body.settings || typeof body.settings !== 'object') return NextResponse.json({ error: 'settings required' }, { status: 400 })
  await setEmailGate(normaliseEmailGate({ ...(await getEmailGate()), ...(body.settings as object) }))
  return NextResponse.json(await payload())
}

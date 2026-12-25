import { NextResponse } from 'next/server'
import { isCronAuthorised } from '@/lib/changes/daily'
import { reportError } from '@/lib/monitoring/report'
import { sendTrainingReminders } from '@/lib/push/members'

export const dynamic = 'force-dynamic'
export const maxDuration = 300

/** The morning's training reminders (`lib/push/members`), at a kinder hour than the daily job's. Vercel Cron calls it (see vercel.json). */
async function handle(req: Request) {
  if (!isCronAuthorised(req.headers)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  try {
    return NextResponse.json({ ok: true, ...(await sendTrainingReminders()) })
  } catch (err) {
    console.error('[cron/reminders] run failed:', err)
    await reportError(err, { surface: 'cron', severity: 'error', path: '/api/cron/reminders', context: {} })
    return NextResponse.json({ error: 'Failed' }, { status: 500 })
  }
}

export const GET = handle
export const POST = handle

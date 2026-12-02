import { NextResponse, type NextRequest } from 'next/server'
import { cleanEmail, saveStackEmail, type StackEmailQuiz } from '@/lib/stack-emails/store'
import { stackCopyEmail } from '@/lib/stack-emails/email'
import { getResolvedCatalogue } from '@/lib/catalogue/resolve'
import { appBaseUrl } from '@/lib/notify'
import { reportErrorAsync } from '@/lib/monitoring/report'

/**
 * POST /api/stack-email — the email test's gate: an address given to see a
 * stack (`lib/experiments/email-gate.ts`).
 *
 * `{ email, marketingOptIn, quiz, sessionId, productIds }`. Saved with the
 * visit it came from, so the hub can join it to that visit's funnel, and a copy
 * of the stack goes to the address: the product names (looked up here, never
 * taken from the browser) and a link back to it.
 *
 * Open to anyone, like the competition's entry, and rate-limited per instance.
 * The answer never says whether an address was seen before.
 */
export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const RATE_LIMIT = 20
const RATE_WINDOW_MS = 60_000
const bucket = { count: 0, resetAt: 0 }
function overRateLimit(): boolean {
  const nowMs = Date.now()
  if (nowMs > bucket.resetAt) {
    bucket.count = 0
    bucket.resetAt = nowMs + RATE_WINDOW_MS
  }
  bucket.count++
  return bucket.count > RATE_LIMIT
}

const QUIZZES: StackEmailQuiz[] = ['quiz', 'v2', 'consult']

export async function POST(req: NextRequest) {
  if (overRateLimit()) return NextResponse.json({ error: 'slow down' }, { status: 429 })
  let body: { email?: unknown; marketingOptIn?: unknown; quiz?: unknown; sessionId?: unknown; productIds?: unknown }
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'invalid body' }, { status: 400 })
  }
  const email = cleanEmail(body.email)
  if (!email) return NextResponse.json({ error: 'invalid-email' }, { status: 400 })
  const quiz = QUIZZES.includes(body.quiz as StackEmailQuiz) ? (body.quiz as StackEmailQuiz) : 'quiz'
  const sessionId = typeof body.sessionId === 'string' && body.sessionId.length <= 80 ? body.sessionId : null

  await saveStackEmail({ email, sessionId, quiz, marketingOptIn: body.marketingOptIn === true })

  // The copy of their stack. Best effort: the stack shows whether or not it sends.
  try {
    const ids = Array.isArray(body.productIds) ? body.productIds.filter((v): v is string => typeof v === 'string').slice(0, 16) : []
    const { products } = await getResolvedCatalogue()
    const names = ids.map((id) => products.find((p) => p.id === id)?.title).filter((t): t is string => Boolean(t))
    const base = appBaseUrl()
    const { queueNotification, deliverIfAutomatic } = await import('@/lib/notify/outbox')
    const queued = await queueNotification({
      userId: null,
      email,
      template: 'stack-copy',
      // One copy per address a day: pressing the button twice sends one.
      dedupeKey: `stack-copy:${email}:${new Date().toISOString().slice(0, 10)}`,
      rendered: stackCopyEmail(names, { stack: `${base}/quiz#stack`, base }),
    })
    await deliverIfAutomatic(queued)
  } catch (err) {
    reportErrorAsync(err, { surface: 'quiz', path: '/api/stack-email' })
  }
  return NextResponse.json({ ok: true })
}

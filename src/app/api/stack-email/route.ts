import { NextResponse, type NextRequest } from 'next/server'
import { cleanEmail, saveStackEmail, type StackEmailQuiz } from '@/lib/stack-emails/store'

/**
 * POST /api/stack-email — the email test's gate: an address given to see a
 * stack (`lib/experiments/email-gate.ts`).
 *
 * `{ email, marketingOptIn, quiz, sessionId }`. Saved with the visit it came
 * from, so the hub can join it to that visit's funnel. Nothing is sent: the
 * engagement emails are off for now (`lib/notify` `EMAILS_OFF`), and news and
 * offers only ever go to someone who ticked the box.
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

  return NextResponse.json({ ok: true })
}

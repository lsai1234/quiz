import { NextResponse, type NextRequest } from 'next/server'
import { cleanEmail, saveStackEmail, type StackEmailQuiz } from '@/lib/stack-emails/store'
import { sendBox } from '@/lib/stack-emails/send-box'

/**
 * POST /api/stack-email — the email test's gate: an address given to see a
 * stack (`lib/experiments/email-gate.ts`).
 *
 * `{ email, marketingOptIn, quiz, sessionId }`. Saved with the visit it came
 * from, so the hub can join it to that visit's funnel. News and offers only ever
 * go to someone who ticked the box. With `sendBox` (product ids: "Email me this
 * box" on the results page), those products are sent once, and `sent` says
 * whether they really went.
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
  let body: { email?: unknown; marketingOptIn?: unknown; quiz?: unknown; sessionId?: unknown; sendBox?: unknown }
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

  const ids = Array.isArray(body.sendBox) ? body.sendBox.filter((id): id is string => typeof id === 'string' && id.length <= 80).slice(0, 12) : []
  return NextResponse.json(ids.length > 0 ? { ok: true, sent: await sendBox(email, ids) } : { ok: true })
}

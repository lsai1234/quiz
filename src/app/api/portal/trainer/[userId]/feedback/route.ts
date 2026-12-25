import { tellMemberOfReply } from '@/lib/push/members'
import { NextResponse } from 'next/server'
import { getFounder, isPortalAuthed } from '@/lib/portal/guard'
import { logMemberAccess } from '@/lib/portal/access-log'
import { getLiveOfferSettings } from '@/lib/offer/store'
import { getUserById } from '@/lib/db/users'
import { getTraining, saveTraining } from '@/lib/training/store'
import { rollWeek } from '@/lib/training/edit'
import { logChange } from '@/lib/training/changes'
import { applyChange, cleanChange, describeChange } from '@/lib/trainer/feedback'
import { FEEDBACK_COPY as F } from '@/lib/trainer/feedback-copy'
import { TRAINER_MAX } from '@/lib/trainer/copy'
import { clearSuggestion, getSuggestions } from '@/lib/trainer/feedback-draft'
import { editablePlan } from '@/lib/trainer/plan-view'
import { getThread, resolveFeedback, TrainerError } from '@/lib/trainer/store'

/**
 * Founders Hub → Trainer → a member's plan feedback (founders only).
 *
 *   POST { messageId, action: 'approve', note, change? }
 *        The suggested change, or the founders' amended one (`change`), made
 *        to their plan under the trainer's name, with the note. The member
 *        sees "Updated by [Name]" on it and in "What's changed".
 *   POST { messageId, action: 'keep', note }
 *        Their plan stays as it is; the note says why.
 *
 * A person decides every change: nothing reaches a plan without this.
 * Logged as an access to their record.
 */
export const dynamic = 'force-dynamic'

type Params = { params: Promise<{ userId: string }> }

export async function POST(req: Request, { params }: Params) {
  const founder = await getFounder()
  if (!founder || !(await isPortalAuthed())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { userId } = await params
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null
  if (!body || typeof body.messageId !== 'string' || (body.action !== 'approve' && body.action !== 'keep')) return NextResponse.json({ error: 'Which feedback?' }, { status: 400 })
  const messageId = body.messageId
  const note = typeof body.note === 'string' ? body.note : ''
  if (!note.trim()) return NextResponse.json({ error: F.keepNeedsNote }, { status: 400 })
  // Checked before anything changes, so a plan never changes without its note.
  if (note.trim().length > TRAINER_MAX) return NextResponse.json({ error: 'too-long' }, { status: 400 })

  const [user, record, settings, thread] = await Promise.all([getUserById(userId), getTraining(userId), getLiveOfferSettings(), getThread(userId)])
  const asked = thread?.messages.find((m) => m.id === messageId && m.from === 'member' && m.feedback?.state === 'waiting')
  if (!user || !thread || !asked?.feedback) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  const name = settings.trainer.name || 'Your trainer'
  const by = founder.name || founder.email
  const now = new Date()
  let plan = null

  if (body.action === 'approve') {
    if (!record.plan) return NextResponse.json({ error: 'No plan' }, { status: 404 })
    const current = rollWeek(record.plan, now)
    const change = cleanChange(body.change, current) ?? (await getSuggestions(userId))[messageId] ?? null
    if (!change || (!change.edits.length && !change.prefs)) return NextResponse.json({ error: 'No change to make' }, { status: 400 })
    const lines = describeChange(current, change)
    const words = asked.feedback.reasons.map((r) => F.reasons[r]).join(', ') || null
    const changed = applyChange(current, change, { name, reason: F.afterFeedback(words), at: now.toISOString() }, now)
    if (!changed) return NextResponse.json({ error: 'gone' }, { status: 409 })
    // "What's changed", in their hub: what changed, under the trainer's name.
    plan = logChange(changed, { by: 'trainer', name, text: F.logText(lines.length ? lines : [F.afterFeedback(words)]) }, now)
    await saveTraining({ ...record, plan })
  }

  try {
    const done = await resolveFeedback(userId, messageId, { state: body.action === 'approve' ? 'changed' : 'kept', text: note, by }, now)
    if (!done) return NextResponse.json({ error: 'Not found' }, { status: 404 })
    await clearSuggestion(userId, messageId)
    await tellMemberOfReply(userId)
    await logMemberAccess({ founderEmail: founder.email, userId, kind: 'member-trainer', path: `/founderhub/trainer?member=${userId}` })
    try {
      const { sendPlanNoteEmail } = await import('@/lib/trainer/emails')
      await sendPlanNoteEmail(done.thread, done.message, settings.trainer)
    } catch {
      /* Saved either way. */
    }
    return NextResponse.json({ ok: true, thread: done.thread, plan: plan ? editablePlan(plan) : null })
  } catch (err) {
    if (err instanceof TrainerError) return NextResponse.json({ error: err.code }, { status: 400 })
    throw err
  }
}

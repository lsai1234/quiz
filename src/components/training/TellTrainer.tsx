'use client'

import { useId, useState } from 'react'
import { Badge, Button, Note, Textarea } from '@/components/system'
import { MEMBER_MAX } from '@/lib/trainer/copy'
import { EXERCISE_REASONS, PLAN_REASONS, type FeedbackReason, type FeedbackTarget } from '@/lib/trainer/feedback'
import { FEEDBACK_COPY as F } from '@/lib/trainer/feedback-copy'
import type { PublicTrainer } from '@/lib/trainer/types'
import { body, meta, stack, strong } from './styles'

/** `sessionId:exerciseId`, or "plan": how the training state lists what's waiting. */
export const feedbackKey = (t: FeedbackTarget) => (t.kind === 'exercise' ? `${t.sessionId}:${t.exerciseId}` : 'plan')

/**
 * "Not liking this? Tell [Name]": on an exercise or the plan, the one way to
 * reach the trainer. Once sent it says so, and that nothing changes in the
 * plan until a person has checked it. While it's waiting, "With [Name]".
 */
export function TellTrainer({
  trainer,
  target,
  about,
  waiting,
  onSent,
  compact = false,
}: {
  trainer: PublicTrainer
  target: FeedbackTarget
  /** The exercise's name, for the heading; the plan's own heading otherwise. */
  about: string | null
  /** Feedback on this is already with the trainer. */
  waiting: boolean
  onSent: (target: FeedbackTarget) => void
  /** A smaller way in, for a row in a list. */
  compact?: boolean
}) {
  const [open, setOpen] = useState(false)
  const [sent, setSent] = useState(false)

  if (sent) {
    return (
      <div className="w-full" data-tell-trainer-sent>
        <Note tone="positive" icon="check" live="polite">
          <span style={{ ...strong, display: 'block' }}>{F.sentTitle(trainer.name)}</span>
          <span style={{ display: 'block', marginTop: 'var(--space-1)' }}>{F.sentBody(trainer.name, trainer.replyHours)}</span>
        </Note>
      </div>
    )
  }
  if (waiting) {
    return (
      <div className="w-full flex flex-wrap items-center" style={{ gap: 'var(--space-2)' }} data-tell-trainer-waiting>
        <Badge tone="info" dot>
          {F.withTrainer(trainer.name)}
        </Badge>
        <span style={meta}>{F.withTrainerLine(trainer.name)}</span>
      </div>
    )
  }
  const label = target.kind === 'exercise' ? F.tellExercise(trainer.name) : F.tellPlan(trainer.name)
  return (
    <div className="w-full" data-tell-trainer={feedbackKey(target)}>
      {!open ? (
        <Button variant={compact ? 'ghost' : 'secondary'} size="sm" icon="chat" aria-expanded={false} onClick={() => setOpen(true)} data-tell-trainer-open>
          {label}
        </Button>
      ) : (
        <FeedbackForm
          trainer={trainer}
          target={target}
          about={about}
          onCancel={() => setOpen(false)}
          onSent={() => {
            setSent(true)
            onSent(target)
          }}
        />
      )}
    </div>
  )
}

function FeedbackForm({ trainer, target, about, onCancel, onSent }: { trainer: PublicTrainer; target: FeedbackTarget; about: string | null; onCancel: () => void; onSent: () => void }) {
  const [reasons, setReasons] = useState<FeedbackReason[]>([])
  const [comment, setComment] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const headingId = useId()
  const choices = target.kind === 'exercise' ? EXERCISE_REASONS : PLAN_REASONS
  const over = comment.length > MEMBER_MAX

  const toggle = (r: FeedbackReason) => {
    setError(null)
    setReasons((rs) => (rs.includes(r) ? rs.filter((x) => x !== r) : [...rs, r]))
  }

  async function send() {
    if (!reasons.length && !comment.trim()) {
      setError(F.needSomething)
      return
    }
    setSending(true)
    setError(null)
    try {
      const res = await fetch('/api/hub/trainer', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'feedback', target, reasons, comment }),
      })
      if (res.ok) {
        onSent()
        return
      }
      const code = ((await res.json().catch(() => ({}))) as { error?: string }).error
      setError(code === 'limit' ? F.limit : code === 'closed' ? F.closed : code === 'gone' ? F.gone : code === 'too-long' ? F.tooLong(MEMBER_MAX) : code === 'empty' ? F.needSomething : F.failed)
    } catch {
      setError(F.failed)
    } finally {
      setSending(false)
    }
  }

  return (
    <section
      aria-labelledby={headingId}
      style={{ ...stack('var(--space-3)'), padding: 'var(--space-4)', borderRadius: 'var(--radius-card)', border: '1px solid var(--accent-line)', background: 'var(--surface-2)' }}
      data-feedback-form
    >
      <div style={stack('var(--space-1)')}>
        <h4 id={headingId} style={strong}>
          {target.kind === 'exercise' && about ? F.titleExercise(about) : F.titlePlan}
        </h4>
        <p style={body}>{F.intro(trainer.name)}</p>
      </div>
      <div role="group" aria-label={F.reasonsLabel} className="flex flex-wrap" style={{ gap: 'var(--space-2)' }} data-feedback-reasons>
        {choices.map((r) => {
          const on = reasons.includes(r)
          return (
            <Button key={r} variant={on ? 'primary' : 'secondary'} size="sm" icon={on ? 'check' : undefined} aria-pressed={on} onClick={() => toggle(r)} data-feedback-reason={r}>
              {F.reasons[r]}
            </Button>
          )
        })}
      </div>
      {reasons.includes('hurts') && (
        <div data-feedback-hurts>
          <Note tone="attention" icon="alert-triangle">
            {F.hurtsNote}
          </Note>
        </div>
      )}
      <Textarea
        label={F.commentLabel}
        placeholder={F.commentPlaceholder}
        rows={3}
        value={comment}
        onChange={(e) => {
          setComment(e.target.value)
          setError(null)
        }}
        error={over ? F.tooLong(MEMBER_MAX) : undefined}
        hint={`${comment.length}/${MEMBER_MAX}`}
        data-feedback-comment
      />
      {error && (
        <Note tone="critical" live="assertive">
          {error}
        </Note>
      )}
      <div className="flex flex-wrap" style={{ gap: 'var(--space-2)' }}>
        <Button variant="primary" icon="send" loading={sending} disabled={sending || over} onClick={() => void send()} data-feedback-send>
          {sending ? F.sending : F.send(trainer.name)}
        </Button>
        <Button variant="ghost" disabled={sending} onClick={onCancel} data-feedback-cancel>
          {F.cancel}
        </Button>
      </div>
      <p style={meta}>{F.medical}</p>
    </section>
  )
}

'use client'

import { useState } from 'react'
import { Badge, Button, Card, Checkbox, Input, Note, Segmented, Select, Textarea } from '@/components/system'
import { TRAINER_MAX } from '@/lib/trainer/copy'
import type { FeedbackSuggestion, PlanChangeDraft } from '@/lib/trainer/feedback'
import { FEEDBACK_COPY as F } from '@/lib/trainer/feedback-copy'
import type { EditablePlan } from '@/lib/trainer/plan-view'
import type { TrainerMessage, TrainerThread } from '@/lib/trainer/types'
import { MINUTES, WEEKDAYS, type Weekday } from '@/lib/training/types'

/** What the thread view sends for each piece of feedback still waiting. */
export interface FeedbackInfo {
  suggestion: FeedbackSuggestion
  /** Alternatives that suit their setup, for an amended swap. */
  options: { id: string; name: string }[]
  /** The exercise as it is now, for an amended dose. */
  current: { sets: number; low: number; high: number } | null
  /** Their setup as it is now, for an amended plan change. */
  prefs: { minutes: number; days: number[] }
}

const META = {
  fontSize: 'var(--text-meta)',
  lineHeight: 'var(--leading-snug)',
  color: 'var(--ink-3)',
} as const
const BODY = {
  fontSize: 'var(--text-body-sm)',
  lineHeight: 'var(--leading-snug)',
  color: 'var(--ink-2)',
} as const
const STRONG = {
  fontSize: 'var(--text-body)',
  fontWeight: 'var(--weight-strong)',
  color: 'var(--ink-1)',
} as const

/**
 * One member's feedback, for a person to decide: the change the rules (and,
 * with AI drafts on, their comment) suggest, ready to approve as it is,
 * amend first, or turn down with a note. Nothing reaches their plan until a
 * founder presses the button; then it shows as "Updated by [Name]".
 */
export function FeedbackDecision({
  userId,
  message,
  info,
  trainerName,
  memberName,
  onDone,
}: {
  userId: string
  message: TrainerMessage
  info: FeedbackInfo
  trainerName: string
  memberName: string
  onDone: (thread: TrainerThread, plan: EditablePlan | null) => void
}) {
  const s = info.suggestion
  const fb = message.feedback!
  const hasChange = s.lines.length > 0
  const [mode, setMode] = useState<'change' | 'keep'>(hasChange ? 'change' : 'keep')
  const [amending, setAmending] = useState(!hasChange)
  const [note, setNote] = useState(hasChange ? s.note : F.noteNoChange)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // The amended change: a swap and a dose for an exercise, minutes and days for the plan.
  const edit = s.edits[0]
  const [swapTo, setSwapTo] = useState(edit?.swapTo ?? '')
  const [sets, setSets] = useState(String(edit?.sets ?? info.current?.sets ?? ''))
  const [low, setLow] = useState(String(edit?.low ?? info.current?.low ?? ''))
  const [high, setHigh] = useState(String(edit?.high ?? info.current?.high ?? ''))
  const [minutes, setMinutes] = useState(String(s.prefs?.minutes ?? info.prefs.minutes))
  const [days, setDays] = useState<number[]>(s.prefs?.days ?? info.prefs.days)

  const amended = (): PlanChangeDraft | null => {
    if (fb.target.kind === 'exercise') {
      const n = (v: string) => (v.trim() && Number.isFinite(Number(v)) ? Number(v) : null)
      const e = {
        sessionId: fb.target.sessionId,
        exerciseId: fb.target.exerciseId,
        swapTo: swapTo || null,
        sets: n(sets),
        low: n(low),
        high: n(high),
      }
      const same = !e.swapTo && e.sets === info.current?.sets && e.low === info.current?.low && e.high === info.current?.high
      return same ? null : { edits: [e], prefs: null }
    }
    const m = Number(minutes)
    const prefs = {
      ...(m !== info.prefs.minutes ? { minutes: m as (typeof MINUTES)[number] } : {}),
      ...(days.join() !== info.prefs.days.join() && days.length ? { days: days as Weekday[] } : {}),
    }
    return Object.keys(prefs).length ? { edits: [], prefs } : null
  }

  async function send() {
    setError(null)
    if (!note.trim()) {
      setError(F.keepNeedsNote)
      return
    }
    const change = mode === 'change' && amending ? amended() : null
    if (mode === 'change' && amending && !change) {
      setError(F.nothingDifferent)
      return
    }
    setBusy(true)
    try {
      const r = await fetch(`/api/portal/trainer/${encodeURIComponent(userId)}/feedback`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messageId: message.id,
          action: mode === 'change' ? 'approve' : 'keep',
          note,
          ...(change ? { change } : {}),
        }),
      })
      const d = (await r.json().catch(() => ({}))) as {
        thread?: TrainerThread
        plan?: EditablePlan | null
        error?: string
      }
      if (!r.ok || !d.thread) {
        setError(d.error === 'gone' ? F.gonePlan : d.error === 'too-long' ? `Keep the note under ${TRAINER_MAX} characters.` : d.error === F.keepNeedsNote ? F.keepNeedsNote : F.failedDecide)
        return
      }
      onDone(d.thread, d.plan ?? null)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div data-feedback-decision={message.id}>
      <Card padding="normal" tone="accent">
        <div className="flex flex-col" style={{ gap: 'var(--space-3)' }}>
          <div className="flex flex-wrap items-center" style={{ gap: 'var(--space-2)' }}>
            <Badge tone="info" dot>
              {F.inboxBadge}
            </Badge>
            <p style={STRONG}>{message.about ?? F.yourPlan}</p>
          </div>
          <div>
            <p style={META}>{F.said(memberName)}</p>
            {fb.reasons.length > 0 && (
              <div className="flex flex-wrap" style={{ gap: 'var(--space-1)', marginTop: 'var(--space-1)' }}>
                {fb.reasons.map((r) => (
                  <Badge key={r} tone={r === 'hurts' ? 'attention' : 'neutral'}>
                    {F.reasons[r]}
                  </Badge>
                ))}
              </div>
            )}
            {fb.comment && (
              <p
                style={{
                  ...BODY,
                  color: 'var(--ink-1)',
                  marginTop: 'var(--space-2)',
                  whiteSpace: 'pre-line',
                }}
              >{`“${fb.comment}”`}</p>
            )}
          </div>
          {s.pain && (
            <Note tone="attention" icon="alert-triangle">
              {F.painFounders}
            </Note>
          )}

          <Segmented
            label={F.modeLabel}
            columns={2}
            value={mode}
            onChange={(v: 'change' | 'keep') => {
              setMode(v)
              setError(null)
              setNote((n) => (v === 'keep' && n === s.note ? F.noteNoChange : v === 'change' && n === F.noteNoChange && hasChange ? s.note : n))
            }}
            options={[
              {
                value: 'change',
                label: F.modeChange,
                sub: F.modeChangeSub(hasChange),
              },
              { value: 'keep', label: F.modeKeep, sub: F.modeKeepSub },
            ]}
          />

          {mode === 'change' && (
            <div className="flex flex-col" style={{ gap: 'var(--space-2)' }} data-feedback-suggestion>
              <p
                style={{
                  ...META,
                  fontWeight: 'var(--weight-strong)',
                  color: 'var(--ink-2)',
                }}
              >
                {F.suggestionTitle}
              </p>
              {hasChange ? (
                <ul
                  style={{
                    ...BODY,
                    paddingLeft: 'var(--space-5)',
                    listStyle: 'disc',
                  }}
                >
                  {s.lines.map((l) => (
                    <li key={l}>{l.replace(/^./, (c) => c.toUpperCase())}</li>
                  ))}
                </ul>
              ) : (
                <p style={BODY}>{F.noSuggestion}</p>
              )}
              {hasChange && <p style={META}>{F.suggestionFrom(s.source)}</p>}
              {s.prefs && <p style={META}>{F.rebuilds}</p>}
              {hasChange && (
                <div>
                  <Button variant="ghost" size="sm" icon="sliders" aria-expanded={amending} onClick={() => setAmending((a) => !a)} data-feedback-amend>
                    {amending ? F.useSuggestion : F.amend}
                  </Button>
                </div>
              )}
              {amending &&
                (fb.target.kind === 'exercise' ? (
                  <div className="flex flex-col" style={{ gap: 'var(--space-2)' }} data-feedback-amend-fields>
                    <Select label="Swap for" value={swapTo} onChange={(e) => setSwapTo(e.target.value)}>
                      <option value="">Keep the exercise</option>
                      {info.options.map((o) => (
                        <option key={o.id} value={o.id}>
                          {o.name}
                        </option>
                      ))}
                    </Select>
                    <div className="grid grid-cols-3" style={{ gap: 'var(--space-2)' }}>
                      <Input label="Sets" inputMode="numeric" value={sets} onChange={(e) => setSets(e.target.value)} />
                      <Input label="Reps from" inputMode="numeric" value={low} onChange={(e) => setLow(e.target.value)} />
                      <Input label="Reps to" inputMode="numeric" value={high} onChange={(e) => setHigh(e.target.value)} />
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col" style={{ gap: 'var(--space-2)' }} data-feedback-amend-fields>
                    <Select label="Session length" value={minutes} onChange={(e) => setMinutes(e.target.value)}>
                      {MINUTES.map((m) => (
                        <option key={m} value={m}>{`${m} minutes`}</option>
                      ))}
                    </Select>
                    <fieldset>
                      <legend style={{ ...META, marginBottom: 'var(--space-1)' }}>Training days</legend>
                      <div className="flex flex-wrap" style={{ gap: 'var(--space-3)' }}>
                        {WEEKDAYS.map((d) => (
                          <Checkbox
                            key={d}
                            label={F.dayShort[d]}
                            checked={days.includes(d)}
                            onChange={(e) => setDays((xs) => (e.target.checked ? [...xs, d].sort((a, b) => a - b) : xs.filter((x) => x !== d)))}
                          />
                        ))}
                      </div>
                    </fieldset>
                  </div>
                ))}
            </div>
          )}

          <Textarea label={F.noteLabel} rows={4} value={note} onChange={(e) => setNote(e.target.value)} hint={F.noteHint(trainerName || 'the trainer')} data-feedback-note />
          {error && (
            <Note tone="critical" live="assertive">
              {error}
            </Note>
          )}
          <div>
            <Button
              variant="primary"
              icon={mode === 'change' ? 'check' : 'send'}
              loading={busy}
              disabled={busy || (mode === 'change' && !hasChange && !amending)}
              onClick={() => void send()}
              data-feedback-decide={mode}
            >
              {mode === 'change' ? F.approve : F.keepSend}
            </Button>
          </div>
        </div>
      </Card>
    </div>
  )
}

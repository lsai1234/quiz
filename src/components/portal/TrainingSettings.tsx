'use client'

import Link from 'next/link'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Badge, Button, Card, Checkbox, Input, Note, Textarea } from '@/components/system'
import { uploadVideo } from '@/lib/media/client'
import { FilePickButton } from './FilePickButton'

/**
 * Settings → Training plan: whether the hub's training plan is on and which
 * coaching phases are, how many members have one, and for each exercise and
 * activity: a tutorial link, the trainer's tip, and an uploaded video. Nothing
 * needs filming: an exercise without a video leads with its steps.
 */

interface Item {
  id: string
  name: string
  group: string
  url: string | null
  tip: string | null
  video: string | null
}
interface View {
  enabled: boolean
  phases: { coaching: boolean; video: boolean; programmes: boolean }
  healthQuestions: boolean
  plans: number
  items: Item[]
}

const PHASES: { key: keyof View['phases']; label: string; hint: string }[] = [
  { key: 'coaching', label: 'Coaching tools', hint: 'Workout mode, how it felt, busy and away weeks, a lighter session, the live calendar, the trainer’s tips and changes, questions in context, nudges and the week-one recap.' },
  { key: 'video', label: 'Video', hint: 'Uploaded videos on exercises, video notes, saved replies and the results page’s proof.' },
  { key: 'programmes', label: 'Programmes and goals', hint: '8- and 12-week programmes, goals with milestones, missed sessions finding a home, warm-ups and cool-downs, and the progress page.' },
]

const HEADING = { fontSize: 'var(--text-title)', fontWeight: 'var(--weight-strong)', fontFamily: 'var(--font-display)', color: 'var(--ink-1)' } as const
const META = { fontSize: 'var(--text-meta)', lineHeight: 'var(--leading-snug)', color: 'var(--ink-3)' } as const
const BODY = { fontSize: 'var(--text-body-sm)', lineHeight: 'var(--leading-snug)', color: 'var(--ink-2)' } as const

const GROUP_LABEL: Record<string, string> = {
  squat: 'Squats',
  hinge: 'Hinges',
  lunge: 'Lunges',
  glute: 'Glutes',
  calf: 'Calves',
  'push-h': 'Presses',
  'push-v': 'Overhead presses',
  'pull-h': 'Rows',
  'pull-v': 'Pulldowns and pull-ups',
  raise: 'Shoulder raises',
  rear: 'Upper back',
  biceps: 'Biceps',
  triceps: 'Triceps',
  core: 'Core',
  conditioning: 'Conditioning',
  mobility: 'Mobility',
  activity: 'Activities and classes',
}

export function TrainingSettings() {
  const [view, setView] = useState<View | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    fetch('/api/portal/training')
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error())))
      .then((v: View) => setView(v))
      .catch(() => setError('Could not load the training settings. Reload the page to try again.'))
  }, [])

  const post = useCallback(async (body: Record<string, unknown>) => {
    const res = await fetch('/api/portal/training', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    const data = await res.json().catch(() => null)
    if (!res.ok) throw new Error(data?.error ?? 'That did not save.')
    setView(data as View)
  }, [])
  const save = useCallback((id: string, url: string | null) => post({ id, url }), [post])

  const groups = useMemo(() => {
    const out = new Map<string, Item[]>()
    for (const item of view?.items ?? []) out.set(item.group, [...(out.get(item.group) ?? []), item])
    return [...out.entries()]
  }, [view])

  if (error && !view) return <Note tone="critical" icon="alert-triangle">{error}</Note>
  if (!view) return <Note tone="neutral" icon="clock">Reading the training settings…</Note>
  const withVideo = view.items.filter((i) => i.url || i.video).length

  return (
    <div style={{ display: 'grid', gap: 'var(--space-6)' }}>
      <Card elevation={1}>
        <div style={{ display: 'grid', gap: 'var(--space-3)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)', flexWrap: 'wrap' }}>
            <h2 style={HEADING}>Training plan</h2>
            <Badge tone={view.enabled ? 'positive' : 'neutral'} dot>
              {view.enabled ? 'On' : 'Off'}
            </Badge>
          </div>
          <p style={BODY}>
            {view.enabled
              ? `On for every member with a hub. ${view.plans} ${view.plans === 1 ? 'member has' : 'members have'} a plan.`
              : 'Off: no member sees it, and the box doesn’t mention it. Turn it on once a qualified coach has reviewed the exercise library in the review pack.'}
          </p>
          <p style={META}>
            The switch is with the other box services: <Link href="/founderhub/settings/offer" style={{ textDecoration: 'underline' }}>Offer → Box services</Link>.
          </p>
        </div>
      </Card>

      <Card elevation={1}>
        <div style={{ display: 'grid', gap: 'var(--space-3)' }} data-coaching-phases>
          <h2 style={HEADING}>Coaching phases</h2>
          <p style={BODY}>All three are on, and each can be switched off here. Every phase needs the training plan on. Try any of them in Settings → Test views.</p>
          {PHASES.map((p) => (
            <Checkbox
              key={p.key}
              label={p.label}
              hint={p.hint}
              checked={view.phases[p.key]}
              onChange={(e) => void post({ services: { [p.key]: e.target.checked } }).catch((err) => setError(err.message))}
              data-phase={p.key}
            />
          ))}
        </div>
      </Card>

      <Card elevation={1}>
        <div style={{ display: 'grid', gap: 'var(--space-3)' }} data-health-check>
          <h2 style={HEADING}>Before a first plan</h2>
          <p style={BODY}>
            Every member sees the health line under their week: “Train at your own level…”. With this on, they’re also shown the seven standard questions as one list, and either say none apply or are
            sent to their GP. We keep that they did it, when, and which wording; never an answer.
          </p>
          <Checkbox
            label="Ask the seven health questions"
            hint="Leave this on until your insurer has said in writing that the line alone is enough. Off, the line is all that’s shown."
            checked={view.healthQuestions}
            onChange={(e) => void post({ services: { healthQuestions: e.target.checked } }).catch((err) => setError(err.message))}
          />
        </div>
      </Card>

      <Card elevation={1}>
        <div style={{ display: 'grid', gap: 'var(--space-5)' }}>
          <div>
            <h2 style={HEADING}>Exercises: videos and tips</h2>
            <p style={{ ...META, marginTop: 'var(--space-1)' }}>
              For each exercise or activity, any of: a video uploaded from your phone (MP4 or MOV), a YouTube or Vimeo link, and the trainer’s tip in their own
              words. Nothing has to be filmed: without a video, the exercise leads with its steps. A video shows on that exercise straight away, as a silent
              loop in workout mode. {withVideo} of {view.items.length} have a video or link.
            </p>
          </div>
          {groups.map(([group, items]) => (
            <section key={group} style={{ display: 'grid', gap: 'var(--space-3)' }}>
              <h3 style={{ ...BODY, fontWeight: 'var(--weight-strong)', color: 'var(--ink-1)' }}>{GROUP_LABEL[group] ?? group}</h3>
              {items.map((item) => (
                <div key={item.id} style={{ display: 'grid', gap: 'var(--space-2)', paddingBottom: 'var(--space-3)', borderBottom: '1px solid var(--edge)' }}>
                  <TutorialRow item={item} onSave={save} />
                  <VideoRow item={item} onSet={(videoId) => post({ id: item.id, videoId })} />
                  <TipRow item={item} onSave={(tip) => post({ id: item.id, tip })} />
                </div>
              ))}
            </section>
          ))}
        </div>
      </Card>
    </div>
  )
}

function TutorialRow({ item, onSave }: { item: Item; onSave: (id: string, url: string | null) => Promise<void> }) {
  const [value, setValue] = useState(item.url ?? '')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const dirty = value.trim() !== (item.url ?? '')
  return (
    <div style={{ display: 'grid', gap: 'var(--space-2)' }} data-tutorial={item.id}>
      <div style={{ display: 'flex', gap: 'var(--space-2)', alignItems: 'flex-end' }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <Input label={item.name} compact type="url" inputMode="url" placeholder="https://" value={value} onChange={(e) => setValue(e.target.value)} />
        </div>
        <Button
          variant="secondary"
          size="sm"
          disabled={!dirty}
          loading={busy}
          onClick={async () => {
            setBusy(true)
            setMessage(null)
            try {
              await onSave(item.id, value.trim() || null)
              setMessage('Saved.')
            } catch (err) {
              setMessage(err instanceof Error ? err.message : 'That did not save.')
            } finally {
              setBusy(false)
            }
          }}
        >
          Save
        </Button>
      </div>
      {message && <p style={META} role="status">{message}</p>}
    </div>
  )
}

/** Upload a video for an exercise, or take it off. */
function VideoRow({ item, onSet }: { item: Item; onSet: (videoId: string | null) => Promise<void> }) {
  const [progress, setProgress] = useState<number | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  async function pick(file: File | undefined) {
    if (!file) return
    setMessage(null)
    setProgress(0)
    try {
      const up = await uploadVideo(file, { endpoint: '/api/portal/media', kind: 'exercise', title: item.name, maxBytes: 60 * 1024 * 1024, onProgress: setProgress })
      await onSet(up.id)
      setMessage('Uploaded. It shows on this exercise now.')
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'The upload didn’t go through.')
    } finally {
      setProgress(null)
    }
  }
  return (
    <div style={{ display: 'grid', gap: 'var(--space-2)' }} data-exercise-video-row={item.id}>
      {item.video && <video src={item.video} muted loop playsInline controls style={{ width: 'calc(var(--space-8) * 6)', maxWidth: '100%', borderRadius: 'var(--radius-card)' }} />}
      <div className="flex flex-wrap items-center" style={{ gap: 'var(--space-2)' }}>
        <FilePickButton accept="video/mp4,video/quicktime,video/webm" onFile={(f) => void pick(f)} variant="secondary" size="sm" icon="plus" loading={progress !== null} aria-label={`Upload a video for ${item.name}`}>
          {progress !== null ? `Uploading ${Math.round(progress * 100)}%` : item.video ? 'Replace video' : 'Upload video'}
        </FilePickButton>
        {item.video && (
          <Button variant="ghost" size="sm" icon="trash" onClick={() => void onSet(null)}>
            Remove video
          </Button>
        )}
      </div>
      {message && <p style={META} role="status">{message}</p>}
    </div>
  )
}

/** The trainer's tip, in their own words: shown to every member as "[Name]'s tip". */
function TipRow({ item, onSave }: { item: Item; onSave: (tip: string | null) => Promise<void> }) {
  const [value, setValue] = useState(item.tip ?? '')
  const [message, setMessage] = useState<string | null>(null)
  const dirty = value.trim() !== (item.tip ?? '')
  return (
    <div style={{ display: 'grid', gap: 'var(--space-2)' }} data-trainer-tip-row={item.id}>
      <Textarea label="The trainer’s tip" hint="A sentence or two, in the trainer’s own words. Coaching only: no health claims or products." rows={2} maxLength={280} value={value} onChange={(e) => setValue(e.target.value)} />
      <div>
        <Button
          variant="secondary"
          size="sm"
          disabled={!dirty}
          onClick={async () => {
            try {
              await onSave(value.trim() || null)
              setMessage('Saved.')
            } catch (err) {
              setMessage(err instanceof Error ? err.message : 'That did not save.')
            }
          }}
        >
          Save tip
        </Button>
      </div>
      {message && <p style={META} role="status">{message}</p>}
    </div>
  )
}

/** A Date as the `datetime-local` input takes it, in this browser's time. */

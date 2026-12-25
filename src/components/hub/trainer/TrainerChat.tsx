'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { Badge, Button, Card, Note, buttonSurface } from '@/components/system'
import { Icon } from '@/components/ui/Icon'
import { useOfferSettings } from '@/hooks/useOfferSettings'
import { HUB_PLAN_COPY } from '@/lib/hub-plan/copy'
import { hubOnSale } from '@/lib/offer/settings'
import { TRAINER_COPY as C } from '@/lib/trainer/copy'
import { FEEDBACK_COPY as F } from '@/lib/trainer/feedback-copy'
import type { MemberTrainerView } from '@/lib/trainer/types'
import { body, col, eyebrow, meta, strong } from '../home/ui'
import { VIDEO_COPY as V } from '@/lib/trainer/video-copy'
import { RealBadge, TrainerAvatar, TrainerIntro, when } from './TrainerBits'
import { Clip, MessageVideo, ShareAsk } from './TrainerVideo'

/**
 * The trainer: who they are, and the conversation so far.
 *
 * Members reach the trainer from their plan now ("Not liking this? Tell
 * [Name]" on an exercise or the plan), so this page reads: their feedback,
 * where it stands, and the trainer's replies, with earlier questions and
 * answers kept. It says plainly that a real person checks and approves every
 * change before it reaches their plan.
 */
export function TrainerChat() {
  const { settings } = useOfferSettings()
  const [view, setView] = useState<MemberTrainerView | null>(null)
  const [failed, setFailed] = useState(false)
  const [rated, setRated] = useState<Record<string, 'helpful' | 'not-quite'>>({})
  const endRef = useRef<HTMLDivElement>(null)

  const load = useCallback(() => {
    if (typeof fetch !== 'function') return
    fetch('/api/hub/trainer')
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error())))
      .then((v: MemberTrainerView) => setView(v))
      .catch(() => setFailed(true))
  }, [])

  useEffect(() => {
    load()
    // A reply may have landed while they were elsewhere.
    const onFocus = () => load()
    window.addEventListener('focus', onFocus)
    return () => window.removeEventListener('focus', onFocus)
  }, [load])

  useEffect(() => {
    endRef.current?.scrollIntoView?.({ block: 'end' })
  }, [view?.messages.length])

  async function rate(messageId: string, rating: 'helpful' | 'not-quite') {
    setRated((r) => ({ ...r, [messageId]: rating }))
    const res = await fetch('/api/hub/trainer', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'rate', messageId, rating }) }).catch(() => null)
    if (res?.ok) setView((await res.json()) as MemberTrainerView)
  }

  async function share(messageId: string, ok: boolean) {
    const res = await fetch('/api/hub/trainer', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'share', messageId, ok }) }).catch(() => null)
    if (res?.ok) setView((await res.json()) as MemberTrainerView)
  }

  if (failed) return <Note tone="critical">{C.failed}</Note>
  if (!view) return null
  if (!view.live || !view.trainer) {
    return (
      <Card padding="roomy">
        <p style={eyebrow}>{C.offTitle}</p>
        <p style={{ ...body, marginTop: 'var(--space-2)' }}>{C.offBody}</p>
      </Card>
    )
  }

  const t = view.trainer
  const go = buttonSurface('primary', 'md')

  return (
    <div style={col('var(--stack)')} data-trainer-chat>
      {/* Who answers. */}
      <Card padding="roomy" glow="accent">
        <div className="flex items-start" style={{ gap: 'var(--space-4)' }}>
          <TrainerAvatar name={t.name} photoUrl={t.photoUrl} size={64} />
          <div className="min-w-0" style={{ flex: 1 }}>
            <p style={eyebrow}>{C.title}</p>
            <h1
              style={{
                fontFamily: 'var(--font-display)',
                fontSize: 'var(--text-display)',
                fontWeight: 'var(--weight-strong)',
                letterSpacing: 'var(--tracking-display)',
                lineHeight: 'var(--leading-tight)',
                color: 'var(--ink-1)',
                marginTop: 'var(--space-1)',
              }}
            >
              {t.name}
            </h1>
            <p style={{ ...meta, marginTop: 'var(--space-1)' }}>{t.role}</p>
            <div style={{ marginTop: 'var(--space-3)' }}>
              <RealBadge />
            </div>
            <p className="flex items-center" style={{ ...meta, gap: 'var(--space-1)', marginTop: 'var(--space-2)' }} data-trainer-reply-time>
              <Icon name="clock" size={12} />
              {view.replyStat ? C.medianReply(view.replyStat.medianHours) : C.replyWithin(t.replyHours)}
            </p>
            {t.answersOn && <p style={{ ...meta, marginTop: 'var(--space-1)' }}>{C.answersOn(t.name, t.answersOn)}</p>}
            {t.qualifications && <p style={{ ...meta, marginTop: 'var(--space-1)' }} data-trainer-qualifications>{C.qualifications(t.qualifications)}</p>}
          </div>
        </div>
        <p style={{ ...strong, fontSize: 'var(--text-body-sm)', marginTop: 'var(--space-4)' }} data-trainer-real>
          {F.realLine(t.name)}
        </p>
        <div style={{ marginTop: 'var(--space-3)' }}>
          <TrainerIntro name={t.name} bio={t.bio} facts={t.facts} />
        </div>
        {view.video && (
          <div style={{ marginTop: 'var(--space-3)' }}>
            <Link href="/myhub/trainer/about" className={buttonSurface('ghost', 'sm').className} style={buttonSurface('ghost', 'sm').style} data-trainer-about-link>
              {V.aboutLink(t.name)} →
            </Link>
          </div>
        )}
      </Card>

      {/* The way to the trainer now: from the plan. */}
      {view.open ? (
        <Card padding="normal" elevation={2}>
          <div style={col('var(--space-3)')} data-trainer-how>
            <p style={strong}>{F.howTitle}</p>
            <p style={body}>{F.howBody(t.name)}</p>
            <div>
              <Link href="/myhub/training" className={go.className} style={go.style} data-trainer-to-plan>
                {F.howCta} →
              </Link>
            </div>
            {view.messages.some((m) => m.from === 'member' && !m.feedback) && <p style={meta}>{F.earlier}</p>}
          </div>
        </Card>
      ) : (
        <Note tone="attention">
          <span data-trainer-closed={view.opened === false ? 'never' : 'ended'}>{view.opened === false ? (hubOnSale(settings) ? C.notOpen(settings.hubPrice.monthly) : C.notOpenOrder) : C.closed}</span>
          <span className="flex flex-wrap" style={{ gap: 'var(--space-2)', marginTop: 'var(--space-3)' }}>
            <Link href="/shop" className={go.className} style={go.style}>
              {C.closedShop}
            </Link>
            {hubOnSale(settings) && (
              <Link href="/shop/hub#join" className={buttonSurface('secondary', 'md').className} style={buttonSurface('secondary', 'md').style}>
                {HUB_PLAN_COPY.cta(settings.hubPrice.monthly)}
              </Link>
            )}
          </span>
        </Note>
      )}

      {/* The conversation. */}
      <section aria-label={C.title} style={col('var(--space-3)')} data-trainer-thread>
        {view.messages.length === 0 && (
          <Card padding="normal">
            <p style={body}>{C.empty}</p>
          </Card>
        )}
        {view.messages.map((m) =>
          m.from === 'member' ? (
            <div key={m.id} className="flex justify-end" data-message="member">
              <div style={{ maxWidth: '85%' }}>
                <div
                  style={{
                    background: 'var(--accent-fill)',
                    border: '1px solid var(--accent-line)',
                    borderRadius: 'var(--radius-card)',
                    borderBottomRightRadius: 'var(--space-1)',
                    padding: 'var(--space-3) var(--space-4)',
                  }}
                >
                  {m.about && <p style={{ ...meta, color: 'var(--accent)', fontWeight: 'var(--weight-strong)', marginBottom: 'var(--space-1)' }}>{C.about(m.about)}</p>}
                  {m.context && <p style={{ ...meta, marginBottom: 'var(--space-1)' }} data-message-context>{C.contextLine(m.context)}</p>}
                  {m.feedback && m.feedback.reasons.length > 0 && (
                    <div className="flex flex-wrap" style={{ gap: 'var(--space-1)', marginBottom: 'var(--space-1)' }} data-feedback-reasons-shown>
                      {m.feedback.reasons.map((r) => (
                        <Badge key={r}>{F.reasons[r]}</Badge>
                      ))}
                    </div>
                  )}
                  {(!m.feedback || m.feedback.comment) && <p style={{ ...body, color: 'var(--ink-1)', whiteSpace: 'pre-line' }}>{m.text}</p>}
                  {m.video && <MessageVideo video={m.video} label={V.formCheckLabel} />}
                </div>
                {m.feedback && (
                  <div className="flex justify-end" style={{ marginTop: 'var(--space-1)' }} data-feedback-state={m.feedback.state}>
                    <Badge tone={m.feedback.state === 'waiting' ? 'info' : m.feedback.state === 'changed' ? 'positive' : 'neutral'} dot>
                      {m.feedback.state === 'waiting' ? F.withTrainer(t.name) : m.feedback.state === 'changed' ? F.updatedBy(t.name) : F.keptBy(t.name)}
                    </Badge>
                  </div>
                )}
                <p style={{ ...meta, textAlign: 'right', marginTop: 'var(--space-1)' }}>{`${C.you} · ${when(m.at)}`}</p>
              </div>
            </div>
          ) : (
            <div key={m.id} className="flex items-end" style={{ gap: 'var(--space-2)' }} data-message="trainer">
              <TrainerAvatar name={t.name} photoUrl={t.photoUrl} size={32} />
              <div style={{ maxWidth: '85%' }}>
                {m.kind === 'welcome' && <p style={{ ...meta, marginBottom: 'var(--space-1)' }} data-welcome-label>{C.welcomeLabel(t.name)}</p>}
                {m.kind === 'change' && m.answers && (
                  <p style={{ ...meta, marginBottom: 'var(--space-1)' }} data-updated-label>
                    {F.updatedBy(t.name)}
                  </p>
                )}
                <div
                  style={{
                    background: 'var(--surface-2)',
                    border: '1px solid var(--edge)',
                    borderRadius: 'var(--radius-card)',
                    borderBottomLeftRadius: 'var(--space-1)',
                    padding: 'var(--space-3) var(--space-4)',
                  }}
                >
                  <p style={{ ...body, color: 'var(--ink-1)', whiteSpace: 'pre-line' }}>{m.text}</p>
                  {m.video && <MessageVideo video={m.video} label={m.video.media ? V.videoNote(t.name) : undefined} />}
                  {m.kind === 'welcome' && t.welcomeVideo && <Clip src={t.welcomeVideo} label={V.welcomeVideo(t.name)} />}
                </div>
                <p style={{ ...meta, marginTop: 'var(--space-1)' }}>{`${t.name} · ${when(m.at)}`}</p>
                {view.coaching && !m.kind && !m.answers && (
                  <div className="flex flex-wrap items-center" style={{ gap: 'var(--space-2)', marginTop: 'var(--space-2)' }} data-rate={m.id}>
                    {(m.rating ?? rated[m.id]) ? (
                      <div>
                        <p style={meta}>{(m.rating ?? rated[m.id]) === 'helpful' ? C.rateThanks : C.rateNotQuiteThanks}</p>
                        {view.video && (m.rating ?? rated[m.id]) === 'helpful' && <ShareAsk shareOk={m.shareOk} onAnswer={(ok) => void share(m.id, ok)} />}
                      </div>
                    ) : (
                      <>
                        <Button variant="ghost" size="sm" icon="check" onClick={() => void rate(m.id, 'helpful')} data-rate-helpful>
                          {C.rateHelpful}
                        </Button>
                        <Button variant="ghost" size="sm" onClick={() => void rate(m.id, 'not-quite')} data-rate-not-quite>
                          {C.rateNotQuite}
                        </Button>
                      </>
                    )}
                  </div>
                )}
              </div>
            </div>
          ),
        )}
        {view.waiting && view.readByTrainer && (
          <p className="flex items-center justify-end" style={{ ...meta, gap: 'var(--space-1)' }} data-read-by-trainer>
            <Icon name="check" size={12} />
            {C.readBy(t.name)}
          </p>
        )}
        {view.waiting && (
          <p className="flex items-center" style={{ ...meta, gap: 'var(--space-2)' }} data-trainer-waiting>
            <Icon name="clock" size={12} />
            {`${C.waiting(t.name)} · ${C.replyWithin(t.replyHours)}`}
          </p>
        )}
        <div ref={endRef} />
      </section>

    </div>
  )
}

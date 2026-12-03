'use client'

import { Button, buttonSurface } from '@/components/system'
import { Icon } from '@/components/ui/Icon'
import { TRAINER_COPY } from '@/lib/trainer/copy'
import type { TrainerVideo } from '@/lib/trainer/types'
import { VIDEO_COPY as V } from '@/lib/trainer/video-copy'
import { col, meta } from '../home/ui'

/**
 * Video in the member's thread: clips that play in place (the trainer's video
 * note, their welcome, and a form check sent before form checks closed, until
 * it expires), and yes or no to sharing a helpful answer.
 */

const day = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })

/** A clip from our own storage plays here; a YouTube or Vimeo link opens there. */
export function MessageVideo({ video, label }: { video: TrainerVideo; label?: string }) {
  if (!video.media) {
    const link = buttonSurface('secondary', 'sm')
    return (
      <div style={{ marginTop: 'var(--space-3)' }}>
        <a href={video.url} target="_blank" rel="noopener noreferrer" className={link.className} style={link.style} data-trainer-video>
          <Icon name="play" size={14} />
          {video.title ? `${TRAINER_COPY.video}: ${video.title}` : TRAINER_COPY.video}
        </a>
      </div>
    )
  }
  if (video.until && Date.parse(video.until) <= Date.now()) {
    return <p style={{ ...meta, marginTop: 'var(--space-2)' }}>{V.formCheckGone}</p>
  }
  return <Clip src={video.url} label={label ?? video.title ?? TRAINER_COPY.video} until={video.until ?? null} />
}

export function Clip({ src, label, until }: { src: string; label: string; until?: string | null }) {
  return (
    <figure style={{ ...col('var(--space-1)'), marginTop: 'var(--space-3)' }} data-clip>
      <video
        src={src}
        poster={`${src}?still=1`}
        controls
        playsInline
        preload="metadata"
        aria-label={label}
        style={{ width: '100%', maxHeight: 'calc(var(--space-8) * 7)', borderRadius: 'var(--radius-card)', background: 'var(--surface-1)' }}
      />
      <figcaption style={meta}>{until ? `${label} · ${V.formCheckUntil(day(until))}` : label}</figcaption>
    </figure>
  )
}

/** After an answer they found helpful: may we show it, without their name? A no (or a later change of mind) takes it down. */
export function ShareAsk({ shareOk, onAnswer }: { shareOk: boolean | null | undefined; onAnswer: (ok: boolean) => void }) {
  if (shareOk === true) {
    return (
      <div className="flex flex-wrap items-center" style={{ gap: 'var(--space-2)', marginTop: 'var(--space-2)' }} data-share="yes">
        <p style={meta}>{V.shareDone}</p>
        <Button variant="ghost" size="sm" onClick={() => onAnswer(false)} data-share-undo>
          {V.shareUndo}
        </Button>
      </div>
    )
  }
  if (shareOk === false) return <p style={{ ...meta, marginTop: 'var(--space-2)' }} data-share="no">{V.shareNoDone}</p>
  return (
    <div style={{ ...col('var(--space-2)'), marginTop: 'var(--space-2)' }} data-share="ask">
      <p style={meta}>{V.shareAsk}</p>
      <div className="flex flex-wrap" style={{ gap: 'var(--space-2)' }}>
        <Button variant="secondary" size="sm" onClick={() => onAnswer(true)} data-share-yes>
          {V.shareYes}
        </Button>
        <Button variant="ghost" size="sm" onClick={() => onAnswer(false)} data-share-no>
          {V.shareNo}
        </Button>
      </div>
    </div>
  )
}

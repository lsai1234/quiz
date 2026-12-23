'use client'

import { useState, type CSSProperties } from 'react'
import { Icon } from '@/components/ui/Icon'
import { HUB_SHOW_COPY as C, clock, type DayItem } from '@/lib/hub-plan/showcase'

/**
 * An example day to drag through. The light travels the arc from six in the
 * morning to midnight, the sky behind it follows, and each product comes up as
 * its time arrives. The control is an ordinary range input, so it works from a
 * keyboard and says the time to a screen reader.
 */
const FROM = 6 * 60
const TO = 24 * 60

const frac = (m: number) => (m - FROM) / (TO - FROM)
/** Where a time sits on the arc, in percent of the box: a shallow half-ellipse. */
const at = (m: number) => {
  const t = frac(m)
  return { left: `${(4 + t * 92).toFixed(2)}%`, top: `${(84 - Math.sin(t * Math.PI) * 66).toFixed(2)}%` }
}

export function DayArc({ items }: { items: DayItem[] }) {
  const [now, setNow] = useState(16 * 60 + 30)
  const next = items.find((i) => i.at >= now) ?? null
  const due = next !== null && next.at - now <= 15
  const line = next ? `${due ? C.dayNow : `${C.dayNext}, ${clock(next.at)}`}` : null
  // Full day at 1pm, night by the end.
  const day = Math.max(0, Math.sin(frac(now) * Math.PI))

  return (
    <div className="sf-hp-arc" style={{ '--day': day.toFixed(3), '--at': frac(now).toFixed(3) } as CSSProperties} data-hub-arc>
      <div aria-hidden className="sf-hp-sky">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none">
          <path d={arcPath(1)} className="sf-hp-arc-line" />
          <path d={arcPath(frac(now))} className="sf-hp-arc-lit" />
        </svg>
        {items.map((i, n) => (
          <span key={i.at} className="sf-hp-pin" style={at(i.at)} data-close={n > 0 && i.at - items[n - 1].at < 90} data-past={i.at < now} data-due={due && i === next}>
            <Icon name={i.icon} size={16} />
          </span>
        ))}
        <span className="sf-hp-orb" style={at(now)} />
        <p className="sf-hp-clock sf-tnum">{clock(now === TO ? 0 : now)}</p>
      </div>
      <div className="sf-hp-next" aria-live="polite" data-due={due}>
        {next ? (
          <>
            <span className="sf-hp-next-icon"><Icon name={next.icon} size={22} /></span>
            <span className="sf-hp-next-words" key={next.at}>
              <span className="sf-tnum">{line}</span>
              <b>{next.what}</b>
              <span>{next.note}</span>
            </span>
          </>
        ) : (
          <>
            <span className="sf-hp-next-icon"><Icon name="check" size={22} /></span>
            <span className="sf-hp-next-words"><b>{C.dayOver}</b></span>
          </>
        )}
      </div>
      <input
        type="range"
        className="sf-hp-range"
        aria-label={C.daySlider}
        aria-valuetext={clock(now === TO ? 0 : now)}
        min={FROM}
        max={TO}
        step={15}
        value={now}
        style={{ '--fill': `${(frac(now) * 100).toFixed(2)}%` } as CSSProperties}
        onChange={(e) => setNow(Number(e.target.value))}
      />
    </div>
  )
}

/** The arc, from the morning as far as `upTo` (0 to 1) of the day. */
function arcPath(upTo: number): string {
  return Array.from({ length: 49 }, (_, i) => {
    const t = (i / 48) * upTo
    return `${i ? 'L' : 'M'}${(4 + t * 92).toFixed(2)} ${(84 - Math.sin(t * Math.PI) * 66).toFixed(2)}`
  }).join('')
}

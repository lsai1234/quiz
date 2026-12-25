'use client'

import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  answerRound,
  finishRound,
  keepGoing,
  ROUND_COPY,
  fillCopy,
  roundView,
  sayOf,
  seeTurn,
  settle,
  stopRound,
  type Lead,
  type Match,
  type PatternRound as Round,
  type RoundView,
  type Sure,
  type Why,
} from '@/lib/consult/patterns/round'
import type { PatternId } from '@/lib/consult/patterns/patterns'
import { haptic, stateTransition } from '@/lib/consult/motion'
import { NextButton, QuietLink, Tile, radioArrows } from '../controls'
import { Plain } from '../pinpoint/parts'
import { Glyph } from '../Glyph'
import type { SceneProps } from '../scenes/registry'

/**
 * Amp's pattern round on screen (phase 4): the pattern-led consult's heart.
 * What to show comes from `roundView`, from the answers alone; this draws it
 * and writes what's tapped. The frame above carries the heading (the question
 * itself, or the screen's title), so a new question is a new heading, and
 * focus moves to it as it does on a new scene.
 *
 * In comfort mode nothing moves by itself: a tap selects, and Next commits it.
 */

const C = ROUND_COPY

const label = {
  fontFamily: 'var(--amp-font-label)',
  fontSize: 'var(--amp-text-data)',
  letterSpacing: 'var(--amp-tracking-data)',
} as const

export function PatternRound({ answers, onAnswer, comfort, onNext }: SceneProps) {
  const view = useMemo(() => roundView(answers), [answers])
  const write = (patterns: Round) => onAnswer({ patterns })
  const [pending, setPending] = useState<string | null>(null)

  // A new screen in the round: the heading takes focus, as on a new scene.
  const key = view.kind === 'question' ? `q:${view.question.id}:${view.asked}` : view.kind
  const first = useRef(true)
  useEffect(() => {
    setPending(null)
    if (first.current) {
      first.current = false
      return
    }
    document.querySelector<HTMLElement>('.amp-consult h1')?.focus({ preventScroll: true })
    if (view.kind === 'turn' || view.kind === 'reveal') haptic('double')
    // Only when the screen changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  switch (view.kind) {
    case 'question': {
      const q = view.question
      const commit = (optionId: string) => {
        setPending(null)
        write(answerRound(answers, q.id, optionId))
      }
      return (
        <div className="flex flex-col" style={{ gap: 'var(--amp-space-4)' }}>
          <div
            role="radiogroup"
            aria-label={q.text}
            // Arrows only move: an answer moves the round on, so it waits for Enter or Space.
            onKeyDown={(e) => radioArrows(e, false)}
            // One answer to a row, statements included: "Sometimes" doesn't fit a third of a phone.
            className="flex flex-col"
            style={{ gap: 'var(--amp-space-2)' }}
          >
            {q.options.map((o) => (
              <Tile
                key={o.id}
                kind="radio"
                layout="row"
                label={o.label}
                selected={pending === o.id}
                onSelect={() => (comfort ? setPending(o.id) : commit(o.id))}
              />
            ))}
          </div>
          {comfort && (
            <NextButton ready={pending !== null} nudge="Pick an answer first." resetKey={q.id} onClick={() => pending && commit(pending)}>
              Next
            </NextButton>
          )}
          {view.why && <WhyLine why={view.why} />}
          {view.canStop && (
            <div className="flex justify-center">
              <QuietLink icon="bolt" onClick={() => write(stopRound(answers))}>
                See my results
              </QuietLink>
            </div>
          )}
        </div>
      )
    }

    case 'turn':
      return (
        <div className="flex flex-col" style={{ gap: 'var(--amp-space-5)' }}>
          <Leads leads={view.leads} />
          {view.steady.length > 0 && <p style={{ color: 'var(--amp-ink-2)', fontSize: 'var(--amp-text-meta)' }}>{fillCopy(C.turn.steady, { a: andList(view.steady) })}</p>}
          <NextButton onClick={() => write(seeTurn(answers))}>{C.turn.button}</NextButton>
        </div>
      )

    case 'reveal':
      return (
        <Reveal
          view={view}
          onSay={(id) => write(sayOf(answers, id, 'not-quite'))}
          onSettle={(id) => write(settle(answers, id))}
          onKeepGoing={() => write(keepGoing(answers))}
          onNext={() => {
            write(finishRound(answers))
            onNext?.()
          }}
        />
      )
  }
}

/* ── The parts ──────────────────────────────────────────────────────────── */

/** The leads: names and dots for how sure Amp is. */
function Leads({ leads }: { leads: Lead[] }) {
  return (
    <div
      className="flex flex-col"
      style={{
        gap: 'var(--amp-space-2)',
        padding: 'var(--amp-space-3) var(--amp-space-4)',
        border: 'var(--amp-hairline) solid var(--amp-edge-strong)',
        borderRadius: 'var(--amp-radius-tile)',
        background: 'var(--amp-glass)',
      }}
    >
      <ul className="flex flex-col" style={{ gap: 'var(--amp-space-2)' }}>
        {leads.map((l) => (
          <li key={l.id} className="flex items-center justify-between" style={{ gap: 'var(--amp-space-3)' }}>
            <span style={{ fontWeight: 'var(--amp-weight-medium)', fontSize: 'var(--amp-text-body)' }}>{l.name}</span>
            <Dots n={l.dots} name={l.name} />
          </li>
        ))}
      </ul>
    </div>
  )
}

function Dots({ n, name }: { n: number; name: string }) {
  return (
    <span role="img" aria-label={`${name}: ${n} of 5`} className="inline-flex" style={{ gap: 'var(--amp-space-1)' }}>
      {[1, 2, 3, 4, 5].map((i) => (
        <span
          key={i}
          aria-hidden
          style={{
            width: 'var(--amp-space-2)',
            height: 'var(--amp-space-2)',
            borderRadius: 'var(--amp-radius-pill)',
            background: i <= n ? 'var(--amp-accent)' : 'var(--amp-edge-strong)',
            transition: stateTransition('background-color'),
          }}
        />
      ))}
    </span>
  )
}

/** Why Amp is asking, in a line. */
function WhyLine({ why }: { why: Why }) {
  // Names sit mid-sentence here, so they drop their capital and keep the bold.
  const [a, b] = why.names.map(lowerFirst)
  return (
    <p style={{ fontSize: 'var(--amp-text-meta)', color: 'var(--amp-ink-2)', borderLeft: 'calc(var(--amp-hairline) * 2) solid var(--amp-accent-line)', paddingLeft: 'var(--amp-space-3)' }}>
      <span style={{ color: 'var(--amp-ink)', fontWeight: 'var(--amp-weight-medium)' }}>{C.why.label}</span>
      <Filled line={C.why[why.kind]} a={a} b={b} />
    </p>
  )
}

/** A line from `ROUND_COPY` with its names in bold. */
function Filled({ line, a, b, habit }: { line: string; a?: string; b?: string; habit?: string }) {
  return (
    <>
      {line.split(/(\{a\}|\{b\}|\{habit\})/).map((part, i) =>
        part === '{a}' || part === '{b}' ? (
          <strong key={i} style={{ color: 'var(--amp-ink)' }}>
            {part === '{a}' ? a : b}
          </strong>
        ) : part === '{habit}' ? (
          habit
        ) : (
          part
        ),
      )}
    </>
  )
}

/* ── The reveal ─────────────────────────────────────────────────────────── */

type RevealView = Extract<RoundView, { kind: 'reveal' }>

/**
 * The end of the round: always the closest match (the frame above names it),
 * how sure Amp is, what they said that points to it, and the first thing to
 * try. The other leads are a tap away.
 */
function Reveal({
  view,
  onSay,
  onSettle,
  onKeepGoing,
  onNext,
}: {
  view: RevealView
  /** "Not me", or taking that back. */
  onSay: (id: PatternId) => void
  onSettle: (id: PatternId) => void
  onKeepGoing: () => void
  onNext: () => void
}) {
  const [top, ...also] = view.matches
  return (
    <div className="flex flex-col" style={{ gap: 'var(--amp-space-5)' }} data-reveal-match={top?.id ?? 'none'}>
      {/* Professional help first, and nothing is sold on the strength of it. */}
      {view.signposts.map((s) => (
        <Card key={s.id} tone="caution">
          <p style={{ color: 'var(--amp-caution)', fontWeight: 'var(--amp-weight-medium)' }}>{C.reveal.signpost}</p>
          <p style={{ marginTop: 'var(--amp-space-1)' }}>{s.text}</p>
        </Card>
      ))}
      {top && (
        <>
          <div className="flex flex-col" style={{ gap: 'var(--amp-space-2)' }}>
            <SureBars sure={top.sure} />
            {top.sure === 1 && <p style={{ color: 'var(--amp-ink-2)', fontSize: 'var(--amp-text-meta)' }}>{view.verdict.hungTogether ? C.reveal.nothingStrong : C.reveal.pulled}</p>}
          </div>
          <Told items={top.told} />
          {top.tryFirst && (
            <Card tone="accent">
              <h2 style={{ fontWeight: 'var(--amp-weight-bold)' }}>{C.reveal.tryFirst}</h2>
              <p style={{ color: 'var(--amp-ink-2)', marginTop: 'var(--amp-space-1)' }}>{top.tryFirst}</p>
            </Card>
          )}
          <MatchLinks match={top} onSay={onSay} onSettle={onSettle} />
        </>
      )}
      {also.length > 0 && (
        <ul className="flex flex-col">
          {also.map((m) => (
            <AlsoPossible key={m.id} match={m} onSay={onSay} onSettle={onSettle} />
          ))}
        </ul>
      )}
      {view.dismissed.map((d) => (
        <p key={d.id} style={{ color: 'var(--amp-ink-2)', fontSize: 'var(--amp-text-meta)' }}>
          {fillCopy(C.reveal.notMeDone, { a: d.name })} <QuietLink onClick={() => onSay(d.id)}>{C.reveal.putBack}</QuietLink>
        </p>
      ))}
      <div className="flex flex-col" style={{ gap: 'var(--amp-space-2)' }}>
        <NextButton onClick={onNext}>{C.reveal.button}</NextButton>
        <p style={{ color: 'var(--amp-ink-2)', fontSize: 'var(--amp-text-meta)', textAlign: 'center' }}>{C.reveal.next}</p>
        {view.canKeepGoing && <Plain onClick={onKeepGoing}>{C.reveal.keepGoing}</Plain>}
      </div>
    </div>
  )
}

/** How sure Amp is: three bars, and the words for it. */
function SureBars({ sure }: { sure: Sure }) {
  return (
    <p className="flex items-center" style={{ gap: 'var(--amp-space-2)', fontWeight: 'var(--amp-weight-medium)' }} data-sure={sure}>
      <span aria-hidden className="inline-flex" style={{ gap: 'var(--amp-space-1)' }}>
        {[1, 2, 3].map((i) => (
          <span key={i} style={{ width: 'var(--amp-space-6)', height: 'var(--amp-space-1)', borderRadius: 'var(--amp-radius-pill)', background: i <= sure ? 'var(--amp-ink)' : 'var(--amp-edge-strong)' }} />
        ))}
      </span>
      {sure === 3 ? C.reveal.sure3 : sure === 2 ? C.reveal.sure2 : C.reveal.sure1}
    </p>
  )
}

/** What they said that points to it, a line each. */
function Told({ items }: { items: string[] }) {
  if (!items.length) return null
  return (
    <section>
      <h2 style={{ fontWeight: 'var(--amp-weight-bold)' }}>{C.reveal.told}</h2>
      <ul className="flex flex-col" style={{ marginTop: 'var(--amp-space-1)' }}>
        {items.map((t) => (
          <li key={t} style={{ padding: 'var(--amp-space-3) 0', borderBottom: 'var(--amp-hairline) solid var(--amp-edge-strong)' }}>
            {t}
          </li>
        ))}
      </ul>
    </section>
  )
}

function MatchLinks({ match: m, onSay, onSettle }: { match: Match; onSay: (id: PatternId) => void; onSettle: (id: PatternId) => void }) {
  return (
    <div className="flex flex-wrap" style={{ gap: 'var(--amp-space-1) var(--amp-space-4)' }}>
      {m.settleIn > 0 && (
        <QuietLink icon="bolt" onClick={() => onSettle(m.id)}>
          {fillCopy(C.reveal.settle, { n: m.settleIn })}
        </QuietLink>
      )}
      <QuietLink onClick={() => onSay(m.id)} aria-label={`${C.reveal.notMe}: ${m.name}`}>
        {C.reveal.notMe}
      </QuietLink>
    </div>
  )
}

function AlsoPossible({ match: m, onSay, onSettle }: { match: Match; onSay: (id: PatternId) => void; onSettle: (id: PatternId) => void }) {
  const [open, setOpen] = useState(false)
  const id = useId()
  return (
    <li style={{ borderBottom: 'var(--amp-hairline) solid var(--amp-edge-strong)' }} data-also={m.id}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(!open)}
        className="amp-press flex w-full items-center justify-between text-left"
        style={{ gap: 'var(--amp-space-3)', minHeight: 'var(--amp-target)', color: 'var(--amp-ink)' }}
      >
        <span>
          <span style={{ color: 'var(--amp-ink-2)' }}>{C.reveal.also}: </span>
          {m.name}
        </span>
        <span aria-hidden className="inline-flex shrink-0" style={{ transform: open ? 'rotate(90deg)' : undefined, transition: stateTransition('transform') }}>
          <Glyph name="next" size={14} />
        </span>
      </button>
      <div id={id} hidden={!open} style={{ paddingBottom: 'var(--amp-space-3)' }}>
        <p style={{ color: 'var(--amp-ink-2)' }}>{m.line}</p>
        <Told items={m.told} />
        <MatchLinks match={m} onSay={onSay} onSettle={onSettle} />
      </div>
    </li>
  )
}

/* ── Small building blocks ──────────────────────────────────────────────── */

function Card({ tone, children }: { tone: 'accent' | 'caution'; children: ReactNode }) {
  return (
    <section
      className="amp-anim-rise"
      style={{
        padding: 'var(--amp-space-4)',
        borderRadius: 'var(--amp-radius-tile)',
        border: `var(--amp-hairline) solid var(--amp-${tone}-line)`,
        background: `var(--amp-${tone}-fill)`,
      }}
    >
      {children}
    </section>
  )
}

function andList(items: string[]): string {
  if (items.length <= 1) return items.join('')
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`
}

const lowerFirst = (s: string) => (s ? s[0].toLowerCase() + s.slice(1) : s)

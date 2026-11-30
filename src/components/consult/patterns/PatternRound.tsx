'use client'

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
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
  toHelps,
  type AreaCell,
  type HeadToHead,
  type Lead,
  type PatternRound as Round,
  type Why,
  SETTLE_IN,
} from '@/lib/consult/patterns/round'
import { SIGNPOSTS } from '@/lib/consult/patterns/sources'
import type { Finding, Verdict } from '@/lib/consult/patterns/verdict'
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
  textTransform: 'uppercase',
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
          <ReadBar value={view.progress} settling={view.settling} />
          {view.leads.length > 0 && <Leads leads={view.leads} compact />}
          {view.headToHead && <HeadToHeadBar pair={view.headToHead} />}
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
          <AreaMap areas={view.areas} />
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
          <ReadBar value={view.progress} settling={null} />
          <Leads leads={view.leads} />
          {view.steady.length > 0 && <p style={{ color: 'var(--amp-ink-2)', fontSize: 'var(--amp-text-meta)' }}>{fillCopy(C.turn.steady, { a: andList(view.steady) })}</p>}
          <NextButton onClick={() => write(seeTurn(answers))}>{C.turn.button}</NextButton>
        </div>
      )

    case 'reveal':
      return (
        <Reveal
          verdict={view.verdict}
          feedback={view.feedback}
          canKeepGoing={view.canKeepGoing}
          onSay={(id, said) => write(sayOf(answers, id, said))}
          onSettle={(id) => write(settle(answers, id))}
          onKeepGoing={() => write(keepGoing(answers))}
          onNext={() => write(toHelps(answers))}
        />
      )

    case 'helps':
      return (
        <div className="flex flex-col" style={{ gap: 'var(--amp-space-5)' }}>
          {view.signposts.length > 0 && <Signposts ids={view.signposts.map((s) => s.id)} />}
          {view.habits.length > 0 && (
            <Section title={C.helps.habits}>
              <ul className="flex flex-col" style={{ gap: 'var(--amp-space-2)' }}>
                {view.habits.map((h) => (
                  <li key={h.id} className="flex" style={{ gap: 'var(--amp-space-2)', alignItems: 'flex-start' }}>
                    <span aria-hidden style={{ color: 'var(--amp-go)', paddingTop: 'var(--amp-space-1)' }}>
                      <Glyph name="check" size={14} />
                    </span>
                    <span>{h.text}</span>
                  </li>
                ))}
              </ul>
            </Section>
          )}
          {view.tests.map((t) => (
            <Card key={`${t.a}-${t.b}`} tone="sun">
              <p style={{ ...label, color: 'var(--amp-sun)' }}>{C.helps.testTitle}</p>
              <p style={{ marginTop: 'var(--amp-space-2)' }}>
                <Filled line={C.helps.test} a={t.a} b={t.b} habit={lowerFirst(t.habit)} />
              </p>
            </Card>
          ))}
          <p style={{ color: 'var(--amp-ink-2)', fontSize: 'var(--amp-text-meta)' }}>{C.helps.next}</p>
          <NextButton
            onClick={() => {
              write(finishRound(answers))
              onNext?.()
            }}
          >
            Carry on
          </NextButton>
        </div>
      )
  }
}

/* ── The parts ──────────────────────────────────────────────────────────── */

/** How far along Amp's read is: a bar that fills as Amp gets surer. No numbers, never backwards. */
function ReadBar({ value, settling }: { value: number; settling: { name: string; asked: number; of: number } | null }) {
  const pct = Math.round(Math.max(0, Math.min(1, value)) * 100)
  const words = pct < 25 ? 'Getting the big picture' : pct < 55 ? 'Taking shape' : pct < 85 ? 'Getting clearer' : 'Nearly there'
  return (
    <div className="flex flex-col" style={{ gap: 'var(--amp-space-1)' }}>
      <div className="flex items-baseline justify-between" style={{ gap: 'var(--amp-space-2)' }}>
        <span style={{ ...label, color: 'var(--amp-accent)' }}>{settling ? `Settling: ${settling.name}` : 'Amp’s read'}</span>
        <span style={{ ...label, color: 'var(--amp-ink-2)' }}>{settling ? `${Math.min(settling.asked + 1, settling.of)} of ${settling.of}` : words}</span>
      </div>
      <div
        role="progressbar"
        aria-label="How far along Amp’s read is"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        aria-valuetext={words}
        style={{ height: 'var(--amp-space-1)', borderRadius: 'var(--amp-radius-pill)', background: 'var(--amp-edge-strong)', overflow: 'hidden' }}
      >
        <div style={{ width: `${pct}%`, height: '100%', borderRadius: 'var(--amp-radius-pill)', background: 'var(--amp-accent)', boxShadow: '0 0 var(--amp-space-2) var(--amp-accent-glow)', transition: stateTransition('width') }} />
      </div>
    </div>
  )
}

/** The leads: names and dots for how sure Amp is. */
function Leads({ leads, compact = false }: { leads: Lead[]; compact?: boolean }) {
  return (
    <div
      className="flex flex-col"
      style={{
        gap: compact ? 'var(--amp-space-1)' : 'var(--amp-space-2)',
        padding: compact ? 'var(--amp-space-2) var(--amp-space-3)' : 'var(--amp-space-3) var(--amp-space-4)',
        border: 'var(--amp-hairline) solid var(--amp-edge-strong)',
        borderRadius: 'var(--amp-radius-tile)',
        background: 'var(--amp-glass)',
      }}
    >
      <p style={{ ...label, color: 'var(--amp-ink-2)' }}>Leads</p>
      <ul className="flex flex-col" style={{ gap: compact ? 'var(--amp-space-1)' : 'var(--amp-space-2)' }}>
        {leads.map((l) => (
          <li key={l.id} className="flex items-center justify-between" style={{ gap: 'var(--amp-space-3)' }}>
            <span style={{ fontFamily: 'var(--amp-font-display)', fontWeight: 'var(--amp-weight-medium)', fontSize: compact ? 'var(--amp-text-meta)' : 'var(--amp-text-body)' }}>{l.name}</span>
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

/** Two lookalikes, and which way the answers lean between them. */
function HeadToHeadBar({ pair }: { pair: HeadToHead }) {
  const a = Math.round(pair.share * 100)
  return (
    <div className="flex flex-col" style={{ gap: 'var(--amp-space-1)' }}>
      <p style={{ ...label, color: 'var(--amp-ink-2)' }}>Head to head</p>
      <div role="img" aria-label={`${pair.a.name} against ${pair.b.name}: leaning ${a >= 50 ? pair.a.name : pair.b.name}`} className="flex" style={{ height: 'var(--amp-space-2)', gap: 'var(--amp-hairline)', borderRadius: 'var(--amp-radius-pill)', overflow: 'hidden' }}>
        <span aria-hidden style={{ width: `${a}%`, background: 'var(--amp-sun)', transition: stateTransition('width') }} />
        <span aria-hidden style={{ flex: 1, background: 'var(--amp-accent)' }} />
      </div>
      <div className="flex justify-between" style={{ gap: 'var(--amp-space-2)', fontSize: 'var(--amp-text-meta)', fontWeight: 'var(--amp-weight-medium)' }}>
        <span style={{ color: 'var(--amp-sun)' }}>{pair.a.name}</span>
        <span style={{ color: 'var(--amp-accent)', textAlign: 'right' }}>{pair.b.name}</span>
      </div>
    </div>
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

/** The twelve areas of life, filling in as they're asked about. */
function AreaMap({ areas }: { areas: AreaCell[] }) {
  return (
    <div className="flex flex-col" style={{ gap: 'var(--amp-space-1)' }}>
      <p style={{ ...label, color: 'var(--amp-ink-2)' }}>Covered so far</p>
      <ul className="grid" style={{ gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 'var(--amp-space-1)' }}>
        {areas.map((c) => {
          const tone = c.state === 'stands-out' ? 'var(--amp-accent)' : c.state === 'steady' ? 'var(--amp-go)' : 'var(--amp-ink-2)'
          const words = c.state === 'stands-out' ? 'something stands out' : c.state === 'steady' ? 'looks steady' : 'not asked yet'
          return (
            <li
              key={c.id}
              aria-label={`${c.label}: ${words}`}
              className="text-center"
              style={{
                padding: 'var(--amp-space-1)',
                fontSize: 'var(--amp-text-data)',
                lineHeight: 'var(--amp-leading-tight)',
                color: tone,
                border: `var(--amp-hairline) solid ${c.state === 'stands-out' ? 'var(--amp-accent-line)' : c.state === 'steady' ? 'var(--amp-go-line)' : 'var(--amp-edge)'}`,
                background: c.state === 'stands-out' ? 'var(--amp-accent-fill)' : c.state === 'steady' ? 'var(--amp-go-fill)' : 'transparent',
                borderRadius: 'var(--amp-radius-chip)',
                transition: stateTransition('background-color', 'border-color', 'color'),
              }}
            >
              {c.label}
            </li>
          )
        })}
      </ul>
    </div>
  )
}

/* ── The reveal ─────────────────────────────────────────────────────────── */

function Reveal({
  verdict,
  feedback,
  canKeepGoing,
  onSay,
  onSettle,
  onKeepGoing,
  onNext,
}: {
  verdict: Verdict
  feedback: Round['feedback']
  canKeepGoing: boolean
  onSay: (id: PatternId, said: 'right' | 'not-quite') => void
  onSettle: (id: PatternId) => void
  onKeepGoing: () => void
  onNext: () => void
}) {
  const causes = verdict.findings.filter((f) => f.kind !== 'reassurance')
  const reassure = verdict.findings.filter((f) => f.kind === 'reassurance')
  return (
    <div className="flex flex-col" style={{ gap: 'var(--amp-space-5)' }}>
      {verdict.signposts.length > 0 && <Signposts ids={verdict.signposts} />}
      {causes.map((f) => (
        <FindingCard key={f.id} finding={f} said={feedback[f.id]} onSay={(s) => onSay(f.id, s)} />
      ))}
      {reassure.map((f) => (
        <Card key={f.id} tone="go">
          <p style={{ ...label, color: 'var(--amp-go)' }}>{C.reveal.reassurance}</p>
          <h2 style={{ fontFamily: 'var(--amp-font-display)', fontWeight: 'var(--amp-weight-bold)', fontSize: 'var(--amp-text-lead)', marginTop: 'var(--amp-space-1)' }}>{f.name}</h2>
          <p style={{ color: 'var(--amp-ink-2)', marginTop: 'var(--amp-space-1)' }}>{f.line}</p>
        </Card>
      ))}
      {verdict.possible.length > 0 && (
        <Section title={C.reveal.closerLook}>
          <ul className="flex flex-col" style={{ gap: 'var(--amp-space-3)' }}>
            {verdict.possible.map((p) => (
              <li key={p.id} className="flex flex-col" style={{ gap: 'var(--amp-space-1)' }}>
                <span style={{ fontFamily: 'var(--amp-font-display)', fontWeight: 'var(--amp-weight-medium)' }}>{p.name}</span>
                <span style={{ color: 'var(--amp-ink-2)', fontSize: 'var(--amp-text-meta)' }}>{p.line}</span>
                {p.settle.length > 0 && (
                  <div>
                    <QuietLink icon="bolt" onClick={() => onSettle(p.id)}>
                      {fillCopy(C.reveal.settle, { n: Math.min(SETTLE_IN, p.settle.length) })}
                    </QuietLink>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </Section>
      )}
      {verdict.unsure.length > 0 && (
        <Section title={C.reveal.cantTell}>
          {verdict.unsure.map((u) => (
            <p key={`${u.a}-${u.b}`} style={{ color: 'var(--amp-ink-2)' }}>
              <Filled line={C.reveal.cantTellLine} a={patternName(verdict, u.a)} b={patternName(verdict, u.b)} />
            </p>
          ))}
        </Section>
      )}
      {verdict.ruledOut.length > 0 && (
        <p style={{ color: 'var(--amp-ink-2)', fontSize: 'var(--amp-text-meta)' }}>
          <span style={{ ...label, color: 'var(--amp-ink-2)' }}>{C.reveal.alsoChecked} · </span>
          {fillCopy(C.reveal.setAside, { a: andList(verdict.ruledOut.map((r) => r.name)) })}
        </p>
      )}
      <div className="flex flex-col" style={{ gap: 'var(--amp-space-2)' }}>
        <NextButton onClick={onNext}>{C.helps.heading}</NextButton>
        {canKeepGoing && <Plain onClick={onKeepGoing}>{C.reveal.keepGoing}</Plain>}
      </div>
    </div>
  )
}

function patternName(v: Verdict, id: string): string {
  return v.findings.find((f) => f.id === id)?.name ?? v.possible.find((p) => p.id === id)?.name ?? id
}

/** One finding: "this, not that, because…", and the person's say. */
function FindingCard({ finding: f, said, onSay }: { finding: Finding; said: 'right' | 'not-quite' | undefined; onSay: (said: 'right' | 'not-quite') => void }) {
  const signpost = f.kind === 'signpost'
  const lookalikes = contrastsShown(f)
  return (
    <Card tone={signpost ? 'caution' : 'accent'}>
      <p style={{ ...label, color: signpost ? 'var(--amp-caution)' : 'var(--amp-accent)' }}>{signpost ? C.reveal.gp : f.sureness === 'Measured' ? C.reveal.measured : C.reveal.likely}</p>
      <h2 style={{ fontFamily: 'var(--amp-font-display)', fontWeight: 'var(--amp-weight-bold)', fontSize: 'var(--amp-text-lead)', marginTop: 'var(--amp-space-1)' }}>
        {f.name}
        {lookalikes[0] && <span style={{ color: 'var(--amp-ink-2)', fontWeight: 'var(--amp-weight-medium)' }}>, not {lowerFirst(lookalikes[0].rivalName)}</span>}
      </h2>
      <p style={{ color: 'var(--amp-ink-2)', marginTop: 'var(--amp-space-1)' }}>{f.line}</p>
      {f.because.length > 0 && (
        <Reasons title={C.reveal.because} items={f.because.map((r) => r.text)} mark="yes" />
      )}
      {lookalikes.map((c) => (
        <Reasons key={c.rival} title={fillCopy(C.reveal.notBecause, { a: lowerFirst(c.rivalName) })} items={c.items} mark="no" />
      ))}
      <div className="flex" role="group" aria-label={`Does ${f.name} sound like you?`} style={{ gap: 'var(--amp-space-2)', marginTop: 'var(--amp-space-3)' }}>
        <Say on={said === 'right'} onClick={() => onSay('right')}>
          Sounds right
        </Say>
        <Say on={said === 'not-quite'} onClick={() => onSay('not-quite')}>
          Not quite
        </Say>
      </div>
      {said === 'not-quite' && (
        <p style={{ color: 'var(--amp-ink-2)', fontSize: 'var(--amp-text-meta)', marginTop: 'var(--amp-space-2)' }}>{C.reveal.notQuite}</p>
      )}
    </Card>
  )
}

/** Lookalikes on a finding's card: the closest two at most. */
const CONTRASTS_SHOWN = 2
/** Reasons under each lookalike, at most. */
const CONTRAST_REASONS = 3

/**
 * "Not that, because…" for the closest lookalikes only. The rival's own tells
 * the answers went against come first, as they say most about why not; then
 * what pointed this way, unless "Because" has already said it. A lookalike
 * with nothing new to say is left off.
 */
function contrastsShown(f: Finding): { rival: string; rivalName: string; items: string[] }[] {
  const said = new Set(f.because.map((r) => r.text))
  return f.contrasts
    .map((c) => {
      const items = [...new Set([...c.notBecause, ...c.because].map((r) => r.text))].filter((t) => !said.has(t)).slice(0, CONTRAST_REASONS)
      items.forEach((t) => said.add(t))
      return { rival: c.rival, rivalName: c.rivalName, items }
    })
    .filter((c) => c.items.length > 0)
    .slice(0, CONTRASTS_SHOWN)
}

function Reasons({ title, items, mark }: { title: string; items: string[]; mark: 'yes' | 'no' }) {
  const unique = [...new Set(items)].slice(0, 4)
  if (!unique.length) return null
  return (
    <div className="flex flex-col" style={{ gap: 'var(--amp-space-1)', marginTop: 'var(--amp-space-3)' }}>
      <p style={{ ...label, color: 'var(--amp-ink-2)' }}>{title}</p>
      <ul className="flex flex-col" style={{ gap: 'var(--amp-space-1)' }}>
        {unique.map((t) => (
          <li key={t} className="flex" style={{ gap: 'var(--amp-space-2)', alignItems: 'flex-start', fontSize: 'var(--amp-text-meta)' }}>
            <span aria-hidden style={{ color: mark === 'yes' ? 'var(--amp-go)' : 'var(--amp-ink-2)', paddingTop: 'var(--amp-hairline)' }}>
              <Glyph name={mark === 'yes' ? 'check' : 'close'} size={12} />
            </span>
            <span>{t}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

function Say({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className="amp-press flex-1"
      style={{
        minHeight: 'var(--amp-target)',
        borderRadius: 'var(--amp-radius-tile)',
        border: `var(--amp-hairline) solid ${on ? 'var(--amp-accent)' : 'var(--amp-edge-strong)'}`,
        background: on ? 'var(--amp-accent-fill)' : 'var(--amp-glass)',
        color: 'var(--amp-ink)',
        fontWeight: 'var(--amp-weight-medium)',
        transition: stateTransition('background-color', 'border-color'),
      }}
    >
      {children}
    </button>
  )
}

/** Professional help: shown first, and nothing is sold on the strength of it. */
function Signposts({ ids }: { ids: string[] }) {
  return (
    <div className="flex flex-col" style={{ gap: 'var(--amp-space-2)' }}>
      {ids.map((id) => {
        const s = SIGNPOSTS.find((x) => x.id === id)
        if (!s) return null
        return (
          <Card key={id} tone="caution">
            <p style={{ ...label, color: 'var(--amp-caution)' }}>{C.helps.signpost}</p>
            <p style={{ marginTop: 'var(--amp-space-1)' }}>{s.text}</p>
          </Card>
        )
      })}
    </div>
  )
}

/* ── Small building blocks ──────────────────────────────────────────────── */

function Card({ tone, children }: { tone: 'accent' | 'go' | 'caution' | 'sun'; children: ReactNode }) {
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

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col" style={{ gap: 'var(--amp-space-2)' }}>
      <h2 style={{ ...label, color: 'var(--amp-ink-2)' }}>{title}</h2>
      {children}
    </section>
  )
}

function andList(items: string[]): string {
  if (items.length <= 1) return items.join('')
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`
}

const lowerFirst = (s: string) => (s ? s[0].toLowerCase() + s.slice(1) : s)

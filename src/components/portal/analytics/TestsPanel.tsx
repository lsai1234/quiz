'use client'

import Link from 'next/link'
import { useState, type ReactNode } from 'react'
import { Badge, Card, EmptyState, Note, Segmented } from '@/components/system'
import type { AnalyticsPayload } from '@/lib/analytics/report-cache'
import type { Segment } from '@/lib/analytics/report'
import { Bar } from './charts'
import { count, money, pct } from './format'
import { Gap, Section, TableView, cardTitle, meta, nums, pctOf, rowLabel, shareOf } from './parts'

/**
 * The Tests tab: each running test's groups side by side, a step at a time,
 * so a founder can see where one group loses people the other keeps, and what
 * each brings in.
 *
 * The groups are small multiples of one bar each rather than two colours of
 * one chart: the group being tested is the accent, the group it is measured
 * against is the neutral baseline, and each bar has its group's name printed
 * beside it. The gap between them is a number in words, never a colour.
 *
 * Every figure counts the same visits as the rest of the page: the period, the
 * filters and the founders' own visits apply here too.
 */

/** Visits per group before a comparison is worth reading. */
export const READABLE_AT = 100

type View = 'kept' | 'lost'

interface Side {
  name: string
  /** Everyone in the group: the first step. */
  total: number
  /** One per step after the first; null where the step doesn't apply to this group. */
  counts: (number | null)[]
  revenuePence: number
}

interface Comparison {
  id: string
  title: string
  status?: ReactNode
  intro: ReactNode
  /** The first step is the group itself; the rest are what the bars show. */
  first: string
  steps: string[]
  notFor: string
  test: Side
  base: Side
  after?: ReactNode
}

export function TestsPanel({ data }: { data: AnalyticsPayload }) {
  const email = emailComparison(data)
  const quiz = quizComparison(data.report.segments)
  const all = [email, quiz].filter((c): c is Comparison => c !== null)
  const [chosen, setChosen] = useState<string>(all[0]?.id ?? 'email')
  const shown = all.find((c) => c.id === chosen) ?? all[0]

  if (!shown) {
    return (
      <EmptyState icon="activity" title="No tests in this period">
        When the email test is on, or both quiz versions have visitors, they show here side by side. Turn the email test on in Settings → The quiz.
      </EmptyState>
    )
  }

  return (
    <div className="flex flex-col" style={{ gap: 'var(--space-4)' }} data-analytics-tests>
      {all.length > 1 && (
        <Segmented
          label="Which test"
          columns={2}
          value={shown.id}
          onChange={setChosen}
          options={all.map((c) => ({ value: c.id, label: c.title, sub: `${count(c.test.total + c.base.total)} visits` }))}
        />
      )}
      <CompareFunnel key={shown.id} c={shown} />
    </div>
  )
}

// ─── The two tests ───────────────────────────────────────────────────────────

function emailComparison(data: AnalyticsPayload): Comparison | null {
  const t = data.emailTest
  if (!t) return null
  const { asked, open } = t.groups
  if (asked.reached + open.reached === 0 && !t.settings.on) return null
  const perVisit = (pence: number, of: number) => (of > 0 ? money(Math.round(pence / of)) : '—')
  return {
    id: 'email',
    title: 'Email before the stack',
    status: (
      <span className="inline-flex items-center flex-wrap" style={{ gap: 'var(--space-2)' }}>
        <Badge tone={t.settings.on ? 'accent' : 'neutral'}>{t.settings.on ? `On · ${t.settings.share}% asked` : 'Off'}</Badge>
        <Link href="/founderhub/settings/quiz" style={{ ...meta, color: 'var(--ink-2)', textDecoration: 'underline' }}>
          Change it in Settings
        </Link>
      </span>
    ),
    intro: (
      <>
        Visits that reached the point their stack shows. <strong style={{ color: 'var(--ink-1)' }}>Asked</strong> had to give an email
        first; <strong style={{ color: 'var(--ink-1)' }}>straight to it</strong> saw their stack straight away.
      </>
    ),
    first: 'Reached their stack',
    steps: ['Gave an email', 'Saw their stack', 'Started checkout', 'Ordered'],
    notFor: 'Not asked',
    test: { name: 'Asked', total: asked.reached, counts: [asked.gaveEmail, asked.sawStack, asked.checkout, asked.ordered], revenuePence: asked.revenuePence },
    base: { name: 'Straight to it', total: open.reached, counts: [null, open.sawStack, open.checkout, open.ordered], revenuePence: open.revenuePence },
    after: (
      <Card elevation={1}>
        <p style={cardTitle}>What each group brought in</p>
        <div className="overflow-x-auto" style={{ marginTop: 'var(--space-3)' }}>
          <table className="w-full" style={{ borderCollapse: 'collapse', ...nums }} data-brought-in>
            <thead>
              <tr>
                <td />
                <th scope="col" style={{ ...meta, textAlign: 'right', fontWeight: 'var(--weight-strong)', padding: '0 0 var(--space-2) var(--space-3)' }}>Asked</th>
                <th scope="col" style={{ ...meta, textAlign: 'right', fontWeight: 'var(--weight-strong)', padding: '0 0 var(--space-2) var(--space-3)' }}>Straight to it</th>
              </tr>
            </thead>
            <tbody>
              <Pair label="Orders" a={`${count(asked.ordered)} · ${pctOf(asked.ordered, asked.reached)}`} b={`${count(open.ordered)} · ${pctOf(open.ordered, open.reached)}`} />
              <Pair label="Money per visit" a={perVisit(asked.revenuePence, asked.reached)} b={perVisit(open.revenuePence, open.reached)} />
              <Pair label="Ordered later, under the email they gave" a={count(asked.laterOrders)} b="—" />
            </tbody>
          </table>
        </div>
        <p style={{ ...meta, marginTop: 'var(--space-3)' }} data-emails-given>
          {`${count(t.emails)} ${t.emails === 1 ? 'email' : 'emails'} given in this period, ${count(t.marketing)} with news and offers ticked. `}
          Those and the later orders count people, so the filters above don&apos;t narrow them.
        </p>
      </Card>
    ),
  }
}

function quizComparison(segments: Segment[]): Comparison | null {
  const arm = segments.find((s) => s.key === 'arm')
  const v1 = arm?.rows.find((r) => r.value === 'v1')
  const v2 = arm?.rows.find((r) => r.value === 'v2')
  if (!v1 || !v2 || v1.started === 0 || v2.started === 0) return null
  return {
    id: 'quiz',
    title: 'Quiz version',
    intro: <>Visits that started the quiz, by the version they were given. The adaptive quiz is the one being tried against the original.</>,
    first: 'Started the quiz',
    steps: ['Finished it', 'Bought'],
    notFor: '—',
    test: { name: v2.label, total: v2.started, counts: [v2.finished, v2.purchased], revenuePence: v2.revenuePence },
    base: { name: v1.label, total: v1.started, counts: [v1.finished, v1.purchased], revenuePence: v1.revenuePence },
  }
}

// ─── Side by side ────────────────────────────────────────────────────────────

/** The count before a step in one group: the last step that applied to it. */
function before(side: Side, i: number): number {
  for (let j = i - 1; j >= 0; j--) {
    const n = side.counts[j]
    if (n !== null) return n
  }
  return side.total
}

function CompareFunnel({ c }: { c: Comparison }) {
  const [view, setView] = useState<View>('kept')
  const readable = Math.min(c.test.total, c.base.total) >= READABLE_AT
  const than = c.base.name.toLowerCase()

  const value = (side: Side, i: number): { rate: number; n: number } | null => {
    const n = side.counts[i]
    if (n === null) return null
    if (view === 'kept') return { rate: shareOf(n, side.total), n }
    const prev = before(side, i)
    return { rate: shareOf(prev - n, prev), n: prev - n }
  }

  const words = (side: Side, v: { rate: number; n: number }) =>
    view === 'kept' ? `${pct(v.rate)} · ${count(v.n)}` : `${pct(v.rate)} left · ${count(v.n)}`

  return (
    <div className="flex flex-col" style={{ gap: 'var(--space-4)' }} data-compare={c.id}>
      <Card elevation={1}>
        <div className="flex items-start justify-between flex-wrap" style={{ gap: 'var(--space-2)' }}>
          <p style={cardTitle}>{c.title}</p>
          {c.status}
        </div>
        <p style={{ ...meta, marginTop: 'var(--space-1)' }}>{c.intro}</p>

        <div className="grid grid-cols-2" style={{ gap: 'var(--space-3)', marginTop: 'var(--space-4)' }} data-compare-groups>
          <GroupSize side={c.test} tone="accent" first={c.first} />
          <GroupSize side={c.base} tone="neutral" first={c.first} />
        </div>

        {!readable && (
          <div style={{ marginTop: 'var(--space-3)' }}>
            <Note tone="info" icon="info">
              Worth reading once each group has {READABLE_AT} visits; until then a few visits either way swing it.
            </Note>
          </div>
        )}

        <div style={{ marginTop: 'var(--space-5)' }}>
          <Segmented
            label="Show"
            columns={2}
            value={view}
            onChange={setView}
            options={[
              { value: 'kept', label: 'Still with us', sub: 'share of the whole group' },
              { value: 'lost', label: 'Lost at each step', sub: 'share who went at that step' },
            ]}
          />
        </div>

        <ol className="flex flex-col" style={{ gap: 'var(--space-5)', marginTop: 'var(--space-5)' }} data-compare-steps>
          {c.steps.map((step, i) => {
            const a = value(c.test, i)
            const b = value(c.base, i)
            return (
              <li key={step} data-compare-step={step}>
                <div className="flex items-baseline justify-between flex-wrap" style={{ gap: 'var(--space-1) var(--space-3)', marginBottom: 'var(--space-2)' }}>
                  <span style={rowLabel}>{step}</span>
                  {a && b && (c.test.total > 0 && c.base.total > 0) && <Gap a={a.rate} b={b.rate} than={than} />}
                </div>
                <div className="flex flex-col" style={{ gap: 'var(--space-2)' }}>
                  <GroupBar side={c.test} v={a} tone="accent" words={words} step={step} notFor={c.notFor} view={view} />
                  <GroupBar side={c.base} v={b} tone="neutral" words={words} step={step} notFor={c.notFor} view={view} />
                </div>
              </li>
            )
          })}
        </ol>

        <TableView
          head={['Step', c.test.name, c.base.name]}
          rows={[
            [c.first, count(c.test.total), count(c.base.total)],
            ...c.steps.map((step, i) => {
              const cell = (side: Side) => {
                const n = side.counts[i]
                if (n === null) return '—'
                const prev = before(side, i)
                return `${count(n)} · ${pctOf(n, side.total)} · lost ${pctOf(prev - n, prev)}`
              }
              return [step, cell(c.test), cell(c.base)]
            }),
          ]}
        />
      </Card>
      {c.after}
    </div>
  )
}

function GroupSize({ side, tone, first }: { side: Side; tone: 'accent' | 'neutral'; first: string }) {
  return (
    <div className="flex items-start" style={{ gap: 'var(--space-2)' }}>
      <span
        aria-hidden
        className="shrink-0"
        style={{ width: 'var(--space-3)', height: 'var(--space-3)', marginTop: 'var(--space-1)', borderRadius: 'var(--chart-mark-radius)', background: tone === 'accent' ? 'var(--accent)' : 'var(--ink-3)' }}
      />
      <span className="min-w-0">
        <span className="block" style={rowLabel}>{side.name}</span>
        <span className="block" style={{ ...meta, ...nums }}>
          {count(side.total)} {first.toLowerCase().startsWith('reached') ? 'reached it' : 'started'}
        </span>
      </span>
    </div>
  )
}

function GroupBar({
  side,
  v,
  tone,
  words,
  step,
  notFor,
  view,
}: {
  side: Side
  v: { rate: number; n: number } | null
  tone: 'accent' | 'neutral'
  words: (side: Side, v: { rate: number; n: number }) => string
  step: string
  notFor: string
  view: View
}) {
  return (
    <div className="grid items-center" style={{ gridTemplateColumns: 'minmax(5.5rem, 7.5rem) minmax(0, 1fr) auto', gap: 'var(--space-3)' }}>
      <span className="truncate" style={{ ...meta, color: 'var(--ink-2)' }} title={side.name}>
        {side.name}
      </span>
      {v ? (
        <Bar
          value={v.rate}
          tone={tone}
          label={`${side.name}, ${step}: ${view === 'kept' ? `${pct(v.rate)}, ${v.n} visits` : `${pct(v.rate)} left at this step, ${v.n} visits`}`}
        />
      ) : (
        <span style={meta}>{notFor}</span>
      )}
      <span className="whitespace-nowrap text-right" style={{ ...meta, ...nums, color: 'var(--ink-1)', minWidth: '4.5rem' }}>
        {v ? words(side, v) : ''}
      </span>
    </div>
  )
}

function Pair({ label, a, b }: { label: string; a: string; b: string }) {
  const cell = { fontSize: 'var(--text-body-sm)', color: 'var(--ink-1)', textAlign: 'right', whiteSpace: 'nowrap', padding: 'var(--space-2) 0 var(--space-2) var(--space-3)', borderTop: '1px solid var(--edge)' } as const
  return (
    <tr>
      <th scope="row" style={{ fontSize: 'var(--text-body-sm)', fontWeight: 'var(--weight-body)', color: 'var(--ink-2)', lineHeight: 'var(--leading-snug)', textAlign: 'left', padding: 'var(--space-2) 0', borderTop: '1px solid var(--edge)' }}>
        {label}
      </th>
      <td style={cell}>{a}</td>
      <td style={cell}>{b}</td>
    </tr>
  )
}

export function TestsSection({ data }: { data: AnalyticsPayload }) {
  return (
    <Section title="Tests, side by side">
      <TestsPanel data={data} />
    </Section>
  )
}

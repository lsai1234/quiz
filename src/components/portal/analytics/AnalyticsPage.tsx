'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Badge, Button, Card, ChargeMeter, Checkbox, EmptyState, Note, Segmented, Select, Skeleton, Tabs } from '@/components/system'
import { Icon } from '@/components/ui/Icon'
import type { AnalyticsPayload, Ladder } from '@/lib/analytics/report-cache'
import {
  DIMENSIONS,
  OTHER,
  formatFilter,
  type DimensionKey,
  type RangeKey,
  type Segment,
  type SeriesPoint,
  type SegmentRow,
  type Totals,
} from '@/lib/analytics/report'
import { Bar, ColumnChart, ShareBar, TrendChart } from './charts'
import { change, count, date, duration, money, pct } from './format'
import { Gap, Section, TableView, cardTitle, figure, meta, nums, rowLabel } from './parts'
import { TestsPanel } from './TestsPanel'

/**
 * The Founders Hub's Analytics page.
 *
 * One question per tab rather than one long scroll: the overview (how many
 * came, and is that going up — pick a figure to plot it), where they leave,
 * how long the quiz takes, who they are (and which of them do better than the
 * rest, on the measure you pick), and the tests, side by side. The tab, the
 * plotted figure and the controls all live in the URL.
 *
 * Every figure counts visits, and every figure on the page is scoped by the one
 * row of controls at the top: the period, the founders' own visits in or out,
 * and any number of "only these" filters. Change one and everything below it
 * re-renders against the same slice, so two numbers on screen never disagree
 * about what they are counting.
 */

const RANGE_OPTIONS: { value: RangeKey; label: string }[] = [
  { value: '24h', label: '24 hours' },
  { value: '7d', label: '7 days' },
  { value: '30d', label: '30 days' },
  { value: '90d', label: '90 days' },
  { value: 'all', label: 'All time' },
]

const PREVIOUS: Record<RangeKey, string> = {
  '24h': 'the 24 hours before',
  '7d': 'the 7 days before',
  '30d': 'the 30 days before',
  '90d': 'the 90 days before',
  all: '',
}

type Metric = 'visits' | 'landing' | 'started' | 'finished' | 'purchased'

const METRICS: { value: Metric; label: string; title: string }[] = [
  { value: 'visits', label: 'Visits', title: 'Visits to any page' },
  { value: 'landing', label: 'Landing', title: 'Opened the landing page' },
  { value: 'started', label: 'Started', title: 'Started the quiz' },
  { value: 'finished', label: 'Finished', title: 'Finished the quiz' },
  { value: 'purchased', label: 'Bought', title: 'Bought after the quiz' },
]

type TabId = 'overview' | 'ads' | 'journey' | 'time' | 'people' | 'tests'

const TABS: { id: TabId; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'ads', label: 'Ads' },
  { id: 'journey', label: 'Drop-off' },
  { id: 'time', label: 'Quiz time' },
  { id: 'people', label: 'People' },
  { id: 'tests', label: 'Tests' },
]

const GROUPS: { id: string; label: string; dims: DimensionKey[] }[] = [
  { id: 'people', label: 'Who', dims: ['age_bracket', 'gender', 'track', 'primary_goal', 'arm', 'door'] },
  { id: 'devices', label: 'Devices', dims: ['device', 'os', 'browser'] },
  { id: 'sources', label: 'Where from', dims: ['channel', 'source', 'campaign', 'country', 'landing_path'] },
  { id: 'when', label: 'When', dims: ['weekday', 'hour'] },
]

/** The Ads tab's own breakdowns: tap one to narrow the page, the orders table included. */
const AD_GROUPS: typeof GROUPS = [{ id: 'ads', label: 'Ads', dims: ['ad', 'entry', 'goal', 'built'] }]

interface View {
  range: RangeKey
  filters: string[]
  internal: boolean
  tab: TabId
  metric: Metric
}

const DEFAULT_METRIC: Metric = 'started'

function readUrl(): View {
  const fallback: View = { range: '30d', filters: [], internal: false, tab: 'overview', metric: DEFAULT_METRIC }
  if (typeof window === 'undefined') return fallback
  const q = new URLSearchParams(window.location.search)
  return {
    range: RANGE_OPTIONS.find((o) => o.value === q.get('range'))?.value ?? fallback.range,
    filters: q.getAll('f'),
    internal: q.get('internal') === '1',
    tab: TABS.find((t) => t.id === q.get('tab'))?.id ?? fallback.tab,
    metric: METRICS.find((m) => m.value === q.get('plot'))?.value ?? fallback.metric,
  }
}

/** What the report is asked for: the slice every figure is counted from. */
function query(range: RangeKey, filters: string[], internal: boolean, fresh = false): string {
  const q = new URLSearchParams({ range })
  for (const f of filters) q.append('f', f)
  if (internal) q.set('internal', '1')
  if (fresh) q.set('fresh', '1')
  return q.toString()
}

/** The page's own address: the slice, plus where the founder is looking. */
function pageQuery(v: View): string {
  const q = new URLSearchParams(query(v.range, v.filters, v.internal))
  if (v.tab !== 'overview') q.set('tab', v.tab)
  if (v.metric !== DEFAULT_METRIC) q.set('plot', v.metric)
  return q.toString()
}

export function AnalyticsPage() {
  const [range, setRange] = useState<RangeKey>('30d')
  const [filters, setFilters] = useState<string[]>([])
  const [internal, setInternal] = useState(false)
  const [ready, setReady] = useState(false)
  const [data, setData] = useState<AnalyticsPayload | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [metric, setMetric] = useState<Metric>(DEFAULT_METRIC)
  const [tab, setTab] = useState<TabId>('overview')
  const request = useRef(0)

  // The view lives in the URL, so a founder can bookmark "last 7 days, phones
  // only, the tests" or send it to the other one. Read once on arrival.
  useEffect(() => {
    const u = readUrl()
    setRange(u.range)
    setFilters(u.filters)
    setInternal(u.internal)
    setTab(u.tab)
    setMetric(u.metric)
    setReady(true)
  }, [])

  useEffect(() => {
    if (!ready) return
    window.history.replaceState(null, '', `${window.location.pathname}?${pageQuery({ range, filters, internal, tab, metric })}`)
  }, [ready, range, filters, internal, tab, metric])

  const load = useCallback(
    (fresh = false) => {
      const id = ++request.current
      setLoading(true)
      setError(null)
      const qs = query(range, filters, internal, fresh)
      fetch(`/api/portal/analytics?${qs}`)
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
        .then((d: AnalyticsPayload) => {
          if (id !== request.current) return
          setData(d)
          setLoading(false)
        })
        .catch(() => {
          if (id !== request.current) return
          setError('Could not load the analytics. Try again in a moment.')
          setLoading(false)
        })
    },
    [range, filters, internal],
  )

  useEffect(() => {
    if (ready) load()
  }, [ready, load])

  // Older visits are rebuilt from their events a few seconds at a time; keep
  // asking until that has finished, so the page fills in without a reload.
  useEffect(() => {
    if (!data?.importing) return
    const t = setTimeout(() => load(), 2500)
    return () => clearTimeout(t)
  }, [data, load])

  const addFilter = (f: string) => {
    if (!f) return
    const dim = f.slice(0, f.indexOf(':'))
    setFilters((current) => [...current.filter((c) => !c.startsWith(`${dim}:`)), f])
  }

  return (
    <div className="flex flex-col" style={{ gap: 'var(--space-6)' }}>
      <Header />

      {/* ── The one row of controls. Everything below is scoped by it. ── */}
      <div className="flex flex-col" style={{ gap: 'var(--space-3)' }}>
        <Segmented label="Period" options={RANGE_OPTIONS} value={range} onChange={setRange} columns="wrap" />
        <div className="flex flex-wrap items-end" style={{ gap: 'var(--space-3)' }}>
          <div className="min-w-0" style={{ flex: '1 1 16rem' }}>
            <Select
              label="Show only"
              compact
              value=""
              onChange={(e) => addFilter(e.target.value)}
              disabled={!data}
            >
              <option value="">Everyone — or narrow to one group…</option>
              {data && <FilterOptions segments={data.report.segments} active={filters} />}
            </Select>
          </div>
          <Checkbox
            label={`Include our own visits${data ? ` (${count(data.report.internalVisits)})` : ''}`}
            checked={internal}
            onChange={(e) => setInternal(e.target.checked)}
          />
        </div>

        {data && data.report.filters.length > 0 && (
          <div className="flex flex-wrap items-center" style={{ gap: 'var(--space-2)' }}>
            <span style={meta}>Only:</span>
            {data.report.filters.map((f) => (
              <span key={formatFilter(f)} className="inline-flex items-center" style={{ gap: 'var(--space-1)' }}>
                <Badge tone="accent">
                  {f.dimLabel}: {f.label}
                </Badge>
                <Button
                  size="sm"
                  variant="ghost"
                  icon="x"
                  aria-label={`Stop filtering by ${f.dimLabel.toLowerCase()}`}
                  onClick={() => setFilters((c) => c.filter((x) => x !== formatFilter(f)))}
                />
              </span>
            ))}
            <Button size="sm" variant="ghost" onClick={() => setFilters([])}>
              Clear all
            </Button>
          </div>
        )}

        {data && (
          <div className="flex items-center flex-wrap" style={{ gap: 'var(--space-2)' }}>
            <span style={{ fontSize: 'var(--text-meta)', color: 'var(--ink-2)' }}>
              Counted at {new Date(data.asOf).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}
              {data.report.range.from && ` · from ${date(data.report.range.from)}`}
            </span>
            <Button size="sm" variant="ghost" icon="refresh" onClick={() => load(true)} loading={loading}>
              Recount
            </Button>
          </div>
        )}
      </div>

      {error && (
        <Note tone="critical" live="assertive">
          {error}
        </Note>
      )}

      {!data ? (
        error ? null : <LoadingFrame />
      ) : (
        // Refetching keeps the frame: the last answer stays on screen, dimmed,
        // rather than the page collapsing to a skeleton on every click.
        <div
          className="flex flex-col"
          aria-busy={loading}
          style={{ gap: 'var(--space-8)', opacity: loading ? 0.55 : 1, transition: 'opacity var(--duration-base) var(--ease-settle)' }}
        >
          <Notices data={data} />
          {data.report.totals.visits === 0 ? (
            <EmptyState icon="activity" title="No visits in this period">
              {data.report.filters.length > 0
                ? 'Nobody in this group visited in this period. Widen the period or clear the filter.'
                : 'Visits appear here as soon as people open the site — counted from our own events, with no third-party tracking.'}
            </EmptyState>
          ) : (
            <Tabs
              label="Analytics views"
              value={tab}
              onChange={(id) => setTab(id as TabId)}
              tabs={TABS.map((t) => ({
                id: t.id,
                label: t.label,
                content: (
                  <div data-analytics-tab={t.id}>
                    {t.id === 'overview' && <Overview data={data} range={range} metric={metric} onMetric={setMetric} onTab={setTab} />}
                    {t.id === 'journey' && (
                      <div className="flex flex-col" style={{ gap: 'var(--space-8)' }}>
                        <Funnel data={data} />
                        <Questions ladders={data.ladders} leftAt={data.report.leftAt} sampled={data.ladderSampled} />
                      </div>
                    )}
                    {t.id === 'time' && <TimeOnQuiz data={data} />}
                    {t.id === 'ads' && (
                      <div className="flex flex-col" style={{ gap: 'var(--space-8)' }}>
                        <AdOrders data={data} />
                        <Breakdowns segments={data.report.segments} onFilter={addFilter} active={filters} groups={AD_GROUPS} title="Visits by ad, way in and goal" />
                      </div>
                    )}
                    {t.id === 'people' && <Breakdowns segments={data.report.segments} onFilter={addFilter} active={filters} />}
                    {t.id === 'tests' && <TestsPanel data={data} />}
                  </div>
                ),
              }))}
            />
          )}
        </div>
      )}
    </div>
  )
}

function Header() {
  return (
    <div>
      <h1
        style={{
          fontSize: 'var(--text-display)',
          fontWeight: 'var(--weight-display)',
          fontFamily: 'var(--font-display)',
          letterSpacing: 'var(--tracking-display)',
          lineHeight: 'var(--leading-tight)',
          color: 'var(--ink-1)',
        }}
      >
        Analytics
      </h1>
      <p style={{ fontSize: 'var(--text-body)', lineHeight: 'var(--leading-loose)', color: 'var(--ink-3)', marginTop: 'var(--space-2)', maxWidth: '42rem' }}>
        How many people come, where they leave, how long the quiz takes them, who they are and how the tests are
        going — from our own anonymous events, a visit at a time.
      </p>
    </div>
  )
}

function LoadingFrame() {
  return (
    <div className="flex flex-col" style={{ gap: 'var(--space-3)' }} aria-busy>
      <div className="grid grid-cols-2 sm:grid-cols-3" style={{ gap: 'var(--space-3)' }}>
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} height="var(--control-lg)" />
        ))}
      </div>
      <Skeleton height="calc(var(--control-lg) * 4)" />
    </div>
  )
}

/** Every value in every breakdown, grouped by what it breaks down. */
function FilterOptions({ segments, active }: { segments: Segment[]; active: string[] }) {
  return (
    <>
      {segments.map((s) => {
        const rows = s.rows.filter((r) => r.value !== OTHER && r.visits > 0)
        if (rows.length === 0) return null
        return (
          <optgroup key={s.key} label={s.label}>
            {rows.map((r) => {
              const f = formatFilter({ dim: s.key, value: r.value })
              return (
                <option key={f} value={f} disabled={active.includes(f)}>
                  {r.label} ({count(r.visits)})
                </option>
              )
            })}
          </optgroup>
        )
      })}
    </>
  )
}

function Notices({ data }: { data: AnalyticsPayload }) {
  const { report } = data
  return (
    <>
      {data.importing && (
        <Note tone="info" icon="clock" live="polite">
          Bringing in visits from before this page existed. The figures fill in as it goes — no need to reload.
        </Note>
      )}
      {report.unrecordedVisits > 0 && (
        <Note tone="info" icon="info">
          {count(report.unrecordedVisits)} of these visits came before page views, devices and sources were recorded
          {report.contextSince ? ` (from ${date(report.contextSince)})` : ''}. They count in the quiz figures, but
          only visits since then are in the landing-page count, and they show as “Not recorded” in the device, browser,
          country and source breakdowns.
        </Note>
      )}
      {report.capped && (
        <Note tone="attention" icon="alert-triangle">
          This period has more visits than the page reads at once, so these figures cover the most recent ones.
          Choose a shorter period for the whole picture.
        </Note>
      )}
    </>
  )
}

// ─── Overview ───────────────────────────────────────────────────────────────

function Overview({
  data,
  range,
  metric,
  onMetric,
  onTab,
}: {
  data: AnalyticsPayload
  range: RangeKey
  metric: Metric
  onMetric: (m: Metric) => void
  onTab: (t: TabId) => void
}) {
  const { report } = data
  return (
    <div className="flex flex-col" style={{ gap: 'var(--space-6)' }}>
      <Kpis
        totals={report.totals}
        previous={report.previous}
        range={range}
        trackingSince={report.contextSince}
        previousFrom={report.range.previousFrom}
        metric={metric}
        onMetric={onMetric}
        onTab={onTab}
      />
      <Trend series={report.series} metric={metric} totals={report.totals} />
      <WorthALook data={data} onTab={onTab} />
    </div>
  )
}

function Kpis({
  totals,
  previous,
  range,
  trackingSince,
  previousFrom,
  metric,
  onMetric,
  onTab,
}: {
  totals: Totals
  previous: Totals | null
  range: RangeKey
  trackingSince: string | null
  previousFrom: string | null
  metric: Metric
  onMetric: (m: Metric) => void
  onTab: (t: TabId) => void
}) {
  const vs = PREVIOUS[range]
  // Page views began with this page. Before then a visit was only seen if it
  // DID something, so a period reaching back past that has fewer visits and
  // landing views on paper than it had — and "up 40%" would be the tracking,
  // not the traffic.
  const sinceTracking = !trackingSince || (previousFrom !== null && previousFrom < trackingSince) ? trackingSince ?? '' : null
  const tiles: {
    label: string
    value: string
    sub?: string
    now: number
    before?: number
    neutral?: boolean
    countedFrom?: string | null
    /** The figure the tile plots, or the tab it opens. */
    plots?: Metric
    opens?: TabId
  }[] = [
    { label: 'Visits', plots: 'visits', value: count(totals.visits), now: totals.visits, before: previous?.visits, sub: `${count(totals.shopVisits)} looked at the shop`, countedFrom: sinceTracking },
    { label: 'Opened the landing page', plots: 'landing', value: count(totals.landing), now: totals.landing, before: previous?.landing, countedFrom: sinceTracking },
    {
      label: 'Started the quiz',
      plots: 'started',
      value: count(totals.started),
      now: totals.started,
      before: previous?.started,
      sub: `${pct(totals.startRate)} of landing-page visits`,
    },
    {
      label: 'Finished it',
      plots: 'finished',
      value: count(totals.finished),
      now: totals.finished,
      before: previous?.finished,
      sub: `${pct(totals.finishRate)} of those who started`,
    },
    {
      label: 'Bought',
      plots: 'purchased',
      value: count(totals.purchased),
      now: totals.purchased,
      before: previous?.purchased,
      sub: `${pct(totals.conversion)} of starters${totals.revenuePence > 0 ? ` · ${money(totals.revenuePence)}` : ''}`,
    },
    {
      label: 'Time to finish',
      opens: 'time',
      value: duration(totals.medianQuizSeconds),
      now: totals.medianQuizSeconds ?? 0,
      before: previous?.medianQuizSeconds ?? undefined,
      sub: 'median, for those who finished',
      // Faster is not obviously better — a rushed quiz builds a worse stack.
      neutral: true,
    },
  ]

  return (
    <section aria-label="Headline figures">
      <p style={{ ...meta, marginBottom: 'var(--space-3)' }}>Pick a figure to plot it below.</p>
      <div className="grid grid-cols-2 sm:grid-cols-3" style={{ gap: 'var(--space-3)' }}>
        {tiles.map((t) => {
          const on = t.plots === metric
          return (
            <Button
              key={t.label}
              layout="stack"
              fullWidth
              aria-pressed={t.plots ? on : undefined}
              onClick={() => (t.plots ? onMetric(t.plots) : t.opens && onTab(t.opens))}
              data-kpi={t.plots ?? t.opens}
            >
              {/* The plotted tile wears the accent filament and a chart glyph:
                  a shape as well as a colour, and aria-pressed for a reader. */}
              <span
                aria-hidden
                style={{ height: '2px', borderRadius: 'var(--radius-pill)', background: on ? 'var(--fill-accent)' : 'transparent', marginBottom: 'var(--space-1)' }}
              />
              <span className="flex items-start justify-between" style={{ gap: 'var(--space-2)' }}>
                <span style={{ ...meta, fontFamily: 'var(--font-body)', fontWeight: 'var(--weight-body)', letterSpacing: 'normal' }}>{t.label}</span>
                {on && <Icon name="activity" size={14} />}
                {t.opens && <Icon name="arrow-right" size={14} />}
              </span>
              <span className="block" style={{ ...figure, marginTop: 'var(--space-1)' }}>
                {t.value}
              </span>
              {t.sub && <span className="block" style={{ ...meta, fontFamily: 'var(--font-body)', fontWeight: 'var(--weight-body)', letterSpacing: 'normal', marginTop: 'var(--space-1)' }}>{t.sub}</span>}
              {range !== 'all' &&
                (t.countedFrom !== undefined && t.countedFrom !== null ? (
                  <span className="block" style={{ ...meta, fontFamily: 'var(--font-body)', fontWeight: 'var(--weight-body)', letterSpacing: 'normal', marginTop: 'var(--space-1)' }}>
                    {t.countedFrom ? `Counted from ${date(t.countedFrom)} — no fair comparison yet` : 'Counted from now on'}
                  </span>
                ) : (
                  <Delta value={change(t.now, t.before)} vs={vs} neutral={t.neutral} />
                ))}
            </Button>
          )
        })}
      </div>
      {totals.allPurchases > totals.purchased && (
        <p style={{ fontSize: 'var(--text-meta)', color: 'var(--ink-2)', marginTop: 'var(--space-2)' }}>
          Plus {count(totals.allPurchases - totals.purchased)} order{totals.allPurchases - totals.purchased === 1 ? '' : 's'} from
          visits that went straight to the shop without the quiz.
        </p>
      )}
    </section>
  )
}

/** Up or down against the period before — with an arrow and a sign, never colour alone. */
function Delta({ value, vs, neutral }: { value: number | null; vs: string; neutral?: boolean }) {
  const text = { ...meta, fontFamily: 'var(--font-body)', fontWeight: 'var(--weight-body)', letterSpacing: 'normal', marginTop: 'var(--space-1)' } as const
  if (value === null) {
    return <span className="block" style={text}>Nothing to compare with yet</span>
  }
  const flat = Math.abs(value) < 0.005
  const up = value > 0
  const colour = flat || neutral ? 'var(--ink-3)' : up ? 'var(--tone-positive)' : 'var(--tone-attention)'
  return (
    <span className="flex items-center" style={{ ...text, color: colour, gap: 'var(--space-1)' }}>
      {!flat && <Icon name={up ? 'trending-up' : 'trending-down'} size={12} />}
      <span>
        {flat ? 'No change' : `${up ? '+' : '−'}${pct(Math.abs(value))}`} on {vs}
      </span>
    </span>
  )
}

function Trend({ series, metric, totals }: { series: SeriesPoint[]; metric: Metric; totals: Totals }) {
  const m = METRICS.find((x) => x.value === metric)!
  const points = series.map((p) => ({ label: p.label, title: p.title, value: p[metric] }))
  const total = metric === 'purchased' ? totals.purchased : totals[metric]
  return (
    <Section title="Over time">
      <Card elevation={1}>
        <div className="flex flex-col" style={{ gap: 'var(--space-4)' }} data-trend={metric}>
          <div className="flex items-baseline justify-between flex-wrap" style={{ gap: 'var(--space-2)' }}>
            <p style={cardTitle}>{m.title}</p>
            <p style={meta}>{count(total)} in this period</p>
          </div>
          <TrendChart points={points} format={(n) => count(Math.round(n))} label={`${m.title}, over time`} />
          <TableView head={['When', m.label]} rows={series.map((p) => [p.title, count(p[metric])])} />
        </div>
      </Card>
    </Section>
  )
}

/**
 * The two or three things on the other tabs most worth a look, each with the
 * way there: the biggest drop, and the email test while it has groups.
 */
function WorthALook({ data, onTab }: { data: AnalyticsPayload; onTab: (t: TabId) => void }) {
  const stages = data.report.funnel
  const worst = stages.slice(1).reduce<(typeof stages)[number] | null>((w, s) => (s.dropped > 0 && (!w || s.dropped > w.dropped) ? s : w), null)
  const worstIndex = worst ? stages.indexOf(worst) : -1
  const test = data.emailTest
  const groups = test && test.groups.asked.reached + test.groups.open.reached > 0 ? test.groups : null
  if (!worst && !groups) return null

  return (
    <Section title="Worth a look">
      <div className="grid sm:grid-cols-2" style={{ gap: 'var(--space-3)' }}>
        {worst && (
          <Card tone="attention" padding="normal">
            <p style={{ fontSize: 'var(--text-body-sm)', lineHeight: 'var(--leading-loose)', color: 'var(--ink-1)' }}>
              The biggest drop is between <strong>{stages[worstIndex - 1].label.toLowerCase()}</strong> and{' '}
              <strong>{worst.label.toLowerCase()}</strong>: {count(worst.dropped)} people, {pct(1 - worst.fromPrevious)} of everyone who got
              that far.
            </p>
            <div style={{ marginTop: 'var(--space-3)' }}>
              <Button size="sm" iconRight="arrow-right" onClick={() => onTab('journey')} data-go="journey">
                See where they leave
              </Button>
            </div>
          </Card>
        )}
        {groups && (
          <Card elevation={1} padding="normal">
            <p style={{ fontSize: 'var(--text-body-sm)', lineHeight: 'var(--leading-loose)', color: 'var(--ink-1)' }}>
              The email test: <strong>{pct(groups.asked.reached ? groups.asked.ordered / groups.asked.reached : 0)}</strong> of those asked ordered,
              against <strong>{pct(groups.open.reached ? groups.open.ordered / groups.open.reached : 0)}</strong> of those who went straight to
              their stack ({count(groups.asked.reached)} and {count(groups.open.reached)} visits).
            </p>
            <div style={{ marginTop: 'var(--space-3)' }}>
              <Button size="sm" iconRight="arrow-right" onClick={() => onTab('tests')} data-go="tests">
                Compare the groups
              </Button>
            </div>
          </Card>
        )}
      </div>
    </Section>
  )
}

// ─── The funnel ─────────────────────────────────────────────────────────────

function Funnel({ data }: { data: AnalyticsPayload }) {
  const [view, setView] = useState<'kept' | 'lost'>('kept')
  const stages = data.report.funnel
  const worst = stages.slice(1).reduce<(typeof stages)[number] | null>((w, s) => (s.dropped > 0 && (!w || s.dropped > w.dropped) ? s : w), null)
  const worstIndex = worst ? stages.indexOf(worst) : -1

  return (
    <Section title="Where people fall off">
      {worst && (
        <div style={{ marginBottom: 'var(--space-3)' }}>
          <Card tone="attention" padding="tight">
            <p style={{ fontSize: 'var(--text-body-sm)', lineHeight: 'var(--leading-loose)', color: 'var(--tone-attention)' }}>
              The biggest drop is between <strong>{stages[worstIndex - 1].label.toLowerCase()}</strong> and{' '}
              <strong>{worst.label.toLowerCase()}</strong>: {count(worst.dropped)} people, {pct(1 - worst.fromPrevious)} of
              everyone who got that far.
            </p>
          </Card>
        </div>
      )}
      <Card elevation={1}>
        <Segmented
          label="Show"
          columns={2}
          value={view}
          onChange={setView}
          options={[
            { value: 'kept', label: 'Still with us', sub: 'share of everyone who landed' },
            { value: 'lost', label: 'Lost at each step', sub: 'share who went at that step' },
          ]}
        />
        <ol className="flex flex-col" style={{ gap: 'var(--space-4)', marginTop: 'var(--space-5)' }} data-funnel={view}>
          {stages.map((s, i) => {
            const lostRate = i === 0 ? 0 : 1 - s.fromPrevious
            const isWorst = i === worstIndex
            return (
              <li key={s.key} data-stage={s.key}>
                <div className="flex items-baseline justify-between" style={{ gap: 'var(--space-2)', marginBottom: 'var(--space-2)' }}>
                  <span style={rowLabel}>{s.label}</span>
                  <span className="whitespace-nowrap" style={{ ...meta, ...nums }}>
                    {view === 'kept' ? (
                      <>
                        <strong style={{ color: 'var(--ink-1)' }}>{count(s.sessions)}</strong> · {pct(s.ofTop)}
                      </>
                    ) : i === 0 ? (
                      <>
                        <strong style={{ color: 'var(--ink-1)' }}>{count(s.sessions)}</strong> to begin with
                      </>
                    ) : (
                      <span style={{ color: isWorst ? 'var(--tone-attention)' : undefined }}>
                        <strong style={{ color: isWorst ? 'var(--tone-attention)' : 'var(--ink-1)' }}>{pct(lostRate)}</strong> left · {count(s.dropped)}
                      </span>
                    )}
                  </span>
                </div>
                {(view === 'kept' || i > 0) && (
                  <ChargeMeter
                    value={view === 'kept' ? Math.max(s.sessions > 0 ? 2 : 0, s.ofTop * 100) : Math.max(s.dropped > 0 ? 2 : 0, lostRate * 100)}
                    label={
                      view === 'kept'
                        ? `${s.label}: ${s.sessions} visits, ${pct(s.ofTop)} of everyone who opened the landing page`
                        : `${s.label}: ${s.dropped} left at this step, ${pct(lostRate)} of those who got that far`
                    }
                    tone={isWorst ? 'attention' : 'accent'}
                    size="sm"
                    showValue={false}
                  />
                )}
                {isWorst && <span className="sr-only"> The biggest drop.</span>}
              </li>
            )
          })}
        </ol>
        <TableView
          head={['Step', 'Visits', 'Of everyone', 'Left at this step']}
          rows={stages.map((s, i) => [s.label, count(s.sessions), pct(s.ofTop), i === 0 ? '—' : `${count(s.dropped)} · ${pct(1 - s.fromPrevious)}`])}
        />
      </Card>
      <p style={{ ...meta, marginTop: 'var(--space-2)' }}>
        Each visit counts at the furthest step it reached. Visits that went straight to the shop are left out here and
        counted in Visits on the overview.
      </p>
    </Section>
  )
}

// ─── Question by question ───────────────────────────────────────────────────

function Questions({ ladders, leftAt, sampled }: { ladders: Ladder[]; leftAt: AnalyticsPayload['report']['leftAt']; sampled: boolean }) {
  const [arm, setArm] = useState<string | null>(null)
  const ladder = ladders.find((l) => l.arm === arm) ?? ladders.reduce<Ladder | null>((b, l) => (!b || l.started > b.started ? l : b), null)
  if (!ladder) return null
  const worst = ladder.steps.reduce<Ladder['steps'][number] | null>((w, s) => (s.dropped > 0 && (!w || s.dropped > w.dropped) ? s : w), null)

  return (
    <Section title="Question by question">
      {ladders.length > 1 && (
        <div style={{ marginBottom: 'var(--space-3)' }}>
          <Segmented
            label="Which quiz"
            options={ladders.map((l) => ({ value: l.arm, label: l.label, sub: `${count(l.started)} started` }))}
            value={ladder.arm}
            onChange={setArm}
            columns={2}
          />
        </div>
      )}
      <Card elevation={1}>
        <div className="flex items-baseline justify-between flex-wrap" style={{ gap: 'var(--space-2)', marginBottom: 'var(--space-4)' }}>
          <p style={cardTitle}>{ladder.label}</p>
          <p style={meta}>
            {count(ladder.started)} started · {count(ladder.completed)} finished
          </p>
        </div>
        <div className="flex flex-col" style={{ gap: 'var(--space-4)' }}>
          {ladder.steps.map((s, i) => (
            <div key={s.stepId}>
              <div className="flex items-baseline justify-between" style={{ gap: 'var(--space-3)', marginBottom: 'var(--space-2)' }}>
                <span className="min-w-0" title={s.stepId} style={{ fontSize: 'var(--text-body-sm)', fontWeight: 'var(--weight-strong)', color: 'var(--ink-1)', lineHeight: 'var(--leading-snug)' }}>
                  <span style={{ color: 'var(--ink-3)', fontVariantNumeric: 'tabular-nums' }}>{i + 1}. </span>
                  {s.label}
                </span>
                <span className="whitespace-nowrap shrink-0" style={{ ...meta, fontVariantNumeric: 'tabular-nums' }}>
                  {count(s.sessions)}
                  {s.dropped > 0 && (
                    <span style={{ color: s === worst ? 'var(--tone-attention)' : 'var(--ink-3)' }}> · −{count(s.dropped)} ({pct(s.dropOffPct)})</span>
                  )}
                  {s.medianSeconds != null && ` · ${duration(s.medianSeconds)}`}
                </span>
              </div>
              <ChargeMeter
                value={Math.max(s.sessions > 0 ? 2 : 0, s.ofStartPct * 100)}
                label={`${s.label}: ${s.sessions} reached it`}
                tone={s === worst ? 'attention' : 'accent'}
                size="sm"
                showValue={false}
              />
            </div>
          ))}
        </div>
        <p style={{ ...meta, marginTop: 'var(--space-4)' }}>
          Reached it · lost since the question before · median time spent on it.
          {sampled && ' This period is long enough that the ladder covers the most recent quiz runs only.'}
        </p>
      </Card>

      {leftAt.total > 0 && (
        <div style={{ marginTop: 'var(--space-3)' }}>
        <Card elevation={1}>
          <p style={cardTitle}>Where the people who left were last seen</p>
          <p style={{ ...meta, marginTop: 'var(--space-1)', marginBottom: 'var(--space-3)' }}>
            {count(leftAt.total)} started and did not finish. The question they were on when they went:
          </p>
          <ol className="flex flex-col" style={{ gap: 'var(--space-3)' }}>
            {leftAt.steps.slice(0, 6).map((s) => (
              <li key={s.stepId}>
                <div className="flex items-baseline justify-between" style={{ gap: 'var(--space-3)', marginBottom: 'var(--space-1)' }}>
                  <span className="min-w-0" title={s.stepId} style={{ fontSize: 'var(--text-body-sm)', color: 'var(--ink-2)' }}>
                    {s.label}
                  </span>
                  <span className="whitespace-nowrap shrink-0" style={{ ...meta, fontVariantNumeric: 'tabular-nums' }}>
                    {count(s.sessions)} · {pct(s.share)}
                  </span>
                </div>
                <ShareBar value={s.share} label={`${pct(s.share)} of leavers`} />
              </li>
            ))}
          </ol>
        </Card>
        </div>
      )}
    </Section>
  )
}

// ─── Time ───────────────────────────────────────────────────────────────────

function TimeOnQuiz({ data }: { data: AnalyticsPayload }) {
  const t = data.report.timing
  const stats: { label: string; value: string; sub: string }[] = [
    { label: 'Typical time to finish', value: duration(t.medianSeconds), sub: `median of ${count(t.finishers)} finishers` },
    {
      label: 'Middle half finish in',
      value: t.p25Seconds !== null && t.p75Seconds !== null ? `${duration(t.p25Seconds)}–${duration(t.p75Seconds)}` : '—',
      sub: 'a quarter are faster, a quarter slower',
    },
    { label: 'Leavers stay for', value: duration(t.medianLeaveSeconds), sub: `median, ${count(t.leavers)} who left mid-quiz` },
    { label: 'A visit lasts', value: duration(t.medianVisitSeconds), sub: 'median, first to last thing done' },
  ]
  return (
    <Section title="Time on the quiz">
      <div className="grid grid-cols-2 sm:grid-cols-4" style={{ gap: 'var(--space-3)', marginBottom: 'var(--space-3)' }}>
        {stats.map((s) => (
          <Card key={s.label} elevation={1} padding="tight">
            <p style={meta}>{s.label}</p>
            <p style={{ fontSize: 'var(--text-lead)', fontWeight: 'var(--weight-display)', fontFamily: 'var(--font-display)', color: 'var(--ink-1)', marginTop: 'var(--space-1)' }}>
              {s.value}
            </p>
            <p style={{ ...meta, marginTop: 'var(--space-1)' }}>{s.sub}</p>
          </Card>
        ))}
      </div>
      {t.finishers > 0 && (
        <Card elevation={1}>
          <p style={{ ...cardTitle, marginBottom: 'var(--space-3)' }}>How long finishing took</p>
          <ColumnChart
            points={t.histogram.map((b) => ({ label: b.label, value: b.count }))}
            format={(n) => count(Math.round(n))}
            label="Finishers by how long the quiz took them"
            showValues
          />
          <TableView head={['Time taken', 'Finishers']} rows={t.histogram.map((b) => [b.label, count(b.count)])} />
        </Card>
      )}
    </Section>
  )
}

// ─── Breakdowns ─────────────────────────────────────────────────────────────

type Measure = 'share' | 'started' | 'finished' | 'bought'

const MEASURES: { value: Measure; label: string; title: string }[] = [
  { value: 'share', label: 'Share', title: 'Share of everyone counted' },
  { value: 'started', label: 'Started', title: 'Started the quiz, of their visits' },
  { value: 'finished', label: 'Finished', title: 'Finished the quiz, of those who started' },
  { value: 'bought', label: 'Bought', title: 'Bought, of those who started' },
]

/** Which measures mean something for a breakdown: a count of starters can't show who started. */
const MEASURES_FOR: Record<Segment['base'], Measure[]> = {
  visits: ['share', 'started', 'finished', 'bought'],
  starters: ['share', 'finished', 'bought'],
  finishers: ['share', 'bought'],
}

/** A row's rate on a measure, as the part and the whole it is counted from. */
function partOf(r: Pick<SegmentRow, 'visits' | 'started' | 'finished' | 'purchased'>, m: Measure): { n: number; of: number } {
  if (m === 'started') return { n: r.started, of: r.visits }
  if (m === 'finished') return { n: r.finished, of: r.started }
  if (m === 'bought') return { n: r.purchased, of: r.started }
  return { n: r.visits, of: 0 }
}

/** Below this many in a row's whole, its rate is said to be from few visits. */
const FEW = 10

/**
 * Orders and revenue by ad: what an ad is judged on, from our own orders
 * (`lib/analytics/ad-orders`). Always the last 7 or 28 days, whatever period
 * the page shows above.
 */
function AdOrders({ data }: { data: AnalyticsPayload }) {
  const [days, setDays] = useState<'d7' | 'd28'>('d7')
  const report = data.adOrders
  if (!report) {
    return (
      <Section title="Orders by ad">
        <Note tone="attention">Orders by ad couldn’t be counted just now. Recount to try again.</Note>
      </Section>
    )
  }
  const rows = report.rows.filter((r) => r[days].plans + r[days].oneOffs > 0)
  const t = report.total[days]
  const head = ['Ad', 'Plans', 'Plan revenue', 'One-offs', 'One-off revenue', 'Total']
  const cell = { padding: 'var(--space-2)', textAlign: 'right' as const, borderBottom: '1px solid var(--edge)', whiteSpace: 'nowrap' as const }
  return (
    <Section
      title="Orders by ad"
      aside={
        <Segmented
          label="Days"
          columns={2}
          value={days}
          onChange={(v) => setDays(v as 'd7' | 'd28')}
          options={[
            { value: 'd7', label: 'Last 7 days' },
            { value: 'd28', label: 'Last 28 days' },
          ]}
        />
      }
    >
      <p style={{ ...meta, marginBottom: 'var(--space-3)' }}>
        From our own orders, not Meta’s figures. The ad is the link’s <code>utm_content</code>. A plan counts once, on its first box, at what
        that month billed.
      </p>
      {report.ignoredFilters.length > 0 && (
        <Note tone="info">
          Orders can only be narrowed by ad, way in and goal, so this table ignores: {report.ignoredFilters.join(', ')}.
        </Note>
      )}
      {rows.length === 0 ? (
        <EmptyState icon="activity" title="No orders in these days">
          Orders from an ad link show here as they come in.
        </EmptyState>
      ) : (
        <Card padding="tight">
          <div className="overflow-x-auto">
            <table className="w-full" data-ad-orders={days} style={{ fontSize: 'var(--text-body-sm)', color: 'var(--ink-1)', borderCollapse: 'collapse', ...nums }}>
              <thead>
                <tr>
                  {head.map((h, i) => (
                    <th key={h} scope="col" style={{ ...cell, textAlign: i === 0 ? 'left' : 'right', color: 'var(--ink-3)', fontSize: 'var(--text-meta)', fontWeight: 'var(--weight-strong)' }}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const c = r[days]
                  return (
                    <tr key={r.ad ?? '(none)'}>
                      <th scope="row" style={{ ...cell, textAlign: 'left', fontWeight: 'var(--weight-strong)', whiteSpace: 'normal', color: r.ad ? 'var(--ink-1)' : 'var(--ink-2)' }}>
                        {r.ad ?? 'No ad'}
                      </th>
                      <td style={cell}>{count(c.plans)}</td>
                      <td style={cell}>{money(c.planPence)}</td>
                      <td style={cell}>{count(c.oneOffs)}</td>
                      <td style={cell}>{money(c.oneOffPence)}</td>
                      <td style={{ ...cell, fontWeight: 'var(--weight-strong)' }}>{money(c.planPence + c.oneOffPence)}</td>
                    </tr>
                  )
                })}
              </tbody>
              <tfoot>
                <tr>
                  <th scope="row" style={{ ...cell, textAlign: 'left', borderBottom: 'none' }}>All orders</th>
                  <td style={{ ...cell, borderBottom: 'none' }}>{count(t.plans)}</td>
                  <td style={{ ...cell, borderBottom: 'none' }}>{money(t.planPence)}</td>
                  <td style={{ ...cell, borderBottom: 'none' }}>{count(t.oneOffs)}</td>
                  <td style={{ ...cell, borderBottom: 'none' }}>{money(t.oneOffPence)}</td>
                  <td style={{ ...cell, borderBottom: 'none', fontWeight: 'var(--weight-strong)' }}>{money(t.planPence + t.oneOffPence)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </Card>
      )}
    </Section>
  )
}

function Breakdowns({
  segments,
  onFilter,
  active,
  groups = GROUPS,
  title = 'Who, on what, from where',
}: {
  segments: Segment[]
  onFilter: (f: string) => void
  active: string[]
  groups?: typeof GROUPS
  title?: string
}) {
  const byKey = useMemo(() => new Map(segments.map((s) => [s.key, s])), [segments])
  const [group, setGroup] = useState(groups[0].id)
  const [measure, setMeasure] = useState<Measure>('share')
  const g = groups.find((x) => x.id === group) ?? groups[0]

  return (
    <Section title={title}>
      <div className="flex flex-col" style={{ gap: 'var(--space-3)' }}>
        {groups.length > 1 && (
          <Segmented label="Break down by" columns={4} value={g.id} onChange={setGroup} options={groups.map((x) => ({ value: x.id, label: x.label }))} />
        )}
        {g.id !== 'when' && (
          <Segmented label="Measure" columns={4} value={measure} onChange={setMeasure} options={MEASURES.map(({ value, label }) => ({ value, label }))} />
        )}
      </div>
      <div className="grid sm:grid-cols-2" style={{ gap: 'var(--space-3)', marginTop: 'var(--space-4)' }} data-breakdown={g.id}>
        {g.dims.map((d) => {
          const s = byKey.get(d)
          if (!s) return null
          return g.id === 'when' ? <WhenCard key={d} segment={s} /> : <BreakdownCard key={d} segment={s} measure={measure} onFilter={onFilter} active={active} />
        })}
      </div>
    </Section>
  )
}

const BASE_TEXT: Record<Segment['base'], (n: number) => string> = {
  visits: (n) => `Of ${count(n)} visits`,
  starters: (n) => `Of ${count(n)} people who started the quiz and answered`,
  finishers: (n) => `Of ${count(n)} people who finished the quiz`,
}

const ONLY_SHARE: Record<Segment['base'], string> = {
  visits: '',
  starters: 'Everyone counted here started the quiz, so this shows the share.',
  finishers: 'Everyone counted here finished the quiz, so this shows the share.',
}

function BreakdownCard({ segment, measure, onFilter, active }: { segment: Segment; measure: Measure; onFilter: (f: string) => void; active: string[] }) {
  const rows = segment.rows.filter((r) => r.visits > 0)
  const people = segment.base !== 'visits'
  const m: Measure = MEASURES_FOR[segment.base].includes(measure) ? measure : 'share'
  const fellBack = m !== measure
  // Everyone in this breakdown on the same measure: the line each bar is read against.
  const all = rows.reduce((a, r) => ({ visits: a.visits + r.visits, started: a.started + r.started, finished: a.finished + r.finished, purchased: a.purchased + r.purchased }), { visits: 0, started: 0, finished: 0, purchased: 0 })
  const whole = partOf(all, m)
  const everyone = m === 'share' || whole.of === 0 ? null : whole.n / whole.of

  return (
    <Card elevation={1}>
      <p style={cardTitle}>{segment.label}</p>
      <p style={{ ...meta, marginTop: 'var(--space-1)', marginBottom: 'var(--space-4)' }}>
        {rows.length === 0
          ? people
            ? 'Nobody has answered this yet in this period.'
            : 'Nothing recorded yet in this period.'
          : m === 'share'
            ? BASE_TEXT[segment.base](segment.total)
            : `${MEASURES.find((x) => x.value === m)!.title}. Everyone: ${everyone === null ? '—' : pct(everyone)}, the line on each bar.`}
        {people && segment.unknown > 0 && rows.length > 0 && ` · ${count(segment.unknown)} left before answering`}
        {fellBack && rows.length > 0 && ` ${ONLY_SHARE[segment.base]}`}
      </p>
      <ul className="flex flex-col" style={{ gap: 'var(--space-4)' }}>
        {rows.map((r) => {
          const f = formatFilter({ dim: segment.key, value: r.value })
          const filtered = active.includes(f)
          const part = partOf(r, m)
          const rate = m === 'share' ? r.share : part.of > 0 ? part.n / part.of : 0
          const rates = [
            segment.base === 'visits' ? `Started ${pct(r.startRate)}` : null,
            segment.base !== 'finishers' && r.started > 0 ? `Finished ${pct(r.finishRate)}` : null,
            r.started > 0 ? `Bought ${pct(r.conversion)}` : null,
          ].filter(Boolean)
          return (
            <li key={String(r.value)}>
              <div className="flex items-baseline justify-between" style={{ gap: 'var(--space-3)', marginBottom: 'var(--space-1)' }}>
                <span className="min-w-0 truncate" title={r.label} style={{ ...rowLabel, color: r.value === null ? 'var(--ink-3)' : 'var(--ink-1)' }}>
                  {r.label}
                </span>
                <span className="whitespace-nowrap shrink-0" style={{ ...meta, ...nums }}>
                  {m === 'share' ? (
                    <>
                      <strong style={{ color: 'var(--ink-1)' }}>{count(r.visits)}</strong> · {pct(r.share)}
                    </>
                  ) : part.of === 0 ? (
                    '—'
                  ) : (
                    <>
                      <strong style={{ color: 'var(--ink-1)' }}>{pct(rate)}</strong> · {count(part.n)} of {count(part.of)}
                    </>
                  )}
                </span>
              </div>
              <Bar
                value={part.of === 0 && m !== 'share' ? 0 : rate}
                mark={everyone}
                label={m === 'share' ? `${r.label}: ${pct(r.share)}` : `${r.label}: ${pct(rate)}, against ${everyone === null ? '—' : pct(everyone)} for everyone`}
              />
              <div className="flex items-center justify-between flex-wrap" style={{ gap: 'var(--space-2)', marginTop: 'var(--space-1)' }}>
                <span style={{ ...meta, ...nums }}>
                  {m === 'share' ? (
                    rates.join(' · ')
                  ) : part.of === 0 ? (
                    'None yet'
                  ) : part.of < FEW ? (
                    `From ${count(part.of)} — too few to read much into`
                  ) : everyone !== null ? (
                    <Gap a={rate} b={everyone} than="everyone" />
                  ) : null}
                </span>
                {r.value !== OTHER && !filtered && (
                  <Button size="sm" variant="ghost" onClick={() => onFilter(f)} aria-label={`Show only ${segment.label.toLowerCase()}: ${r.label}`}>
                    Only these
                  </Button>
                )}
              </div>
            </li>
          )
        })}
      </ul>
      {DIMENSIONS[segment.key].base === 'visits' && rows.length > 0 && (
        <TableView
          head={[segment.label, 'Visits', 'Started', 'Finished', 'Bought']}
          rows={rows.map((r) => [r.label, count(r.visits), count(r.started), count(r.finished), count(r.purchased)])}
        />
      )}
    </Card>
  )
}

function WhenCard({ segment }: { segment: Segment }) {
  const hour = segment.key === 'hour'
  return (
    <Card elevation={1} className={hour ? 'sm:col-span-2' : undefined}>
      <p style={cardTitle}>{segment.label}</p>
      <p style={{ ...meta, marginTop: 'var(--space-1)', marginBottom: 'var(--space-3)' }}>Visits by when they began, UK time</p>
      <ColumnChart
        points={segment.rows.map((r) => ({ label: hour ? r.label.slice(0, 2) : r.label, title: `${r.label} — ${pct(r.startRate)} started the quiz`, value: r.visits }))}
        format={(n) => count(Math.round(n))}
        label={`Visits by ${segment.label.toLowerCase()}`}
        labelEvery={hour ? 3 : 1}
        showValues={!hour}
      />
      <TableView
        head={[hour ? 'Hour' : 'Day', 'Visits', 'Started', 'Bought']}
        rows={segment.rows.map((r) => [r.label, count(r.visits), count(r.started), count(r.purchased)])}
      />
    </Card>
  )
}


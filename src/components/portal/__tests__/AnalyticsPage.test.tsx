import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AnalyticsPage } from '../analytics/AnalyticsPage'
import { buildReport, resolveRange } from '@/lib/analytics/report'
import type { SessionRow } from '@/lib/analytics/sessions'
import type { AnalyticsPayload } from '@/lib/analytics/report-cache'

/**
 * The Analytics page, rendered from a real report. What it pins is the wiring:
 * the figures on screen are the report's, and the controls at the top change
 * the request every figure comes from.
 */

const NOW = Date.now()
const at = new Date(NOW - 3_600_000).toISOString()

let n = 0
function row(over: Partial<SessionRow> = {}): SessionRow {
  n++
  return {
    session_id: `s${n}`, first_seen: at, last_seen: at, events: 1, internal: 0,
    landing_path: '/', source: 'Instagram', channel: 'Social', campaign: null,
    device: 'mobile', os: 'iOS', browser: 'Instagram app', country: 'GB', arm: 'v1', door: null,
    landing_at: at, shop_at: null, quiz_start_at: null, quiz_done_at: null, results_at: null,
    basket_at: null, checkout_at: null, purchase_at: null, purchase_pence: null, subscribed: null,
    quiz_ms: null, abandon_ms: null, last_step: null, steps_seen: null,
    age_bracket: null, gender: null, track: null, primary_goal: null,
    ...over,
  }
}

function payload(): AnalyticsPayload {
  const rows = [
    row(),
    row({ device: 'desktop', quiz_start_at: at, door: 'quiz', last_step: 'personal', abandon_ms: 30_000 }),
    row({ quiz_start_at: at, quiz_done_at: at, results_at: at, checkout_at: at, purchase_at: at, purchase_pence: 4799, quiz_ms: 130_000, age_bracket: '25-34', gender: 'female' }),
  ]
  return {
    asOf: new Date(NOW).toISOString(),
    report: buildReport({ rows, previousRows: [row()], range: resolveRange('30d', NOW, null), labelForStep: () => 'A little about you.', contextSince: at }),
    ladders: [{ arm: 'v1', label: 'Original quiz', started: 2, completed: 1, steps: [] }],
    ladderSampled: false,
    importing: false,
    emailTest: {
      settings: { on: true, share: 25 },
      groups: {
        asked: { reached: 120, gaveEmail: 90, sawStack: 90, checkout: 20, ordered: 6, revenuePence: 30_000, laterOrders: 2 },
        open: { reached: 360, gaveEmail: 0, sawStack: 350, checkout: 70, ordered: 20, revenuePence: 90_000, laterOrders: 0 },
      },
      emails: 90,
      marketing: 30,
    },
  }
}

const fetchMock = jest.fn()

beforeEach(() => {
  fetchMock.mockReset().mockImplementation(() => Promise.resolve({ ok: true, json: () => Promise.resolve(payload()) }))
  global.fetch = fetchMock as unknown as typeof fetch
  window.history.replaceState(null, '', '/founderhub/analytics')
})

const lastUrl = () => String(fetchMock.mock.calls[fetchMock.mock.calls.length - 1][0])

const opened = () => screen.findByRole('region', { name: 'Headline figures' })

describe('AnalyticsPage', () => {
  it('shows the report’s figures', async () => {
    const user = userEvent.setup()
    render(<AnalyticsPage />)
    const kpis = await opened()
    expect(within(kpis).getByRole('button', { name: /^Visits/ })).toHaveTextContent('3')
    expect(within(kpis).getByRole('button', { name: /^Bought/ })).toHaveTextContent('50% of starters · £47.99')
    expect(within(kpis).getByRole('button', { name: /^Time to finish/ })).toHaveTextContent('2m 10s')
    expect(screen.getByRole('button', { name: 'See where they leave' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'See where they leave' }))
    expect(screen.getByRole('tab', { name: 'Drop-off' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByText(/The biggest drop is between/, { selector: '[role="tabpanel"]:not([hidden]) p' })).toBeVisible()
    expect(screen.getByText('Where the people who left were last seen')).toBeVisible()
  })

  it('plots the figure that is picked, and keeps the tab and the figure in the URL', async () => {
    const user = userEvent.setup()
    render(<AnalyticsPage />)
    const kpis = await opened()
    const started = within(kpis).getByRole('button', { name: /^Started the quiz/ })
    const visits = within(kpis).getByRole('button', { name: /^Visits/ })
    expect(started).toHaveAttribute('aria-pressed', 'true')
    expect(visits).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByText('Started the quiz', { selector: '[data-trend] p' })).toBeInTheDocument()

    await user.click(visits)
    expect(visits).toHaveAttribute('aria-pressed', 'true')
    expect(started).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByText('Visits to any page')).toBeInTheDocument()
    await waitFor(() => expect(window.location.search).toBe('?range=30d&plot=visits'))

    // The time tile opens its own tab rather than plotting.
    await user.click(within(kpis).getByRole('button', { name: /^Time to finish/ }))
    expect(screen.getByRole('tab', { name: 'Quiz time' })).toHaveAttribute('aria-selected', 'true')
    await waitFor(() => expect(window.location.search).toBe('?range=30d&tab=time&plot=visits'))
    // Changing tabs is not a new question: the report isn't asked for again.
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('opens on the tab and figure in the URL', async () => {
    window.history.replaceState(null, '', '/founderhub/analytics?range=7d&tab=tests&plot=purchased')
    render(<AnalyticsPage />)
    expect(await screen.findByRole('tab', { name: 'Tests' })).toHaveAttribute('aria-selected', 'true')
    await waitFor(() => expect(lastUrl()).toBe('/api/portal/analytics?range=7d'))
  })

  it('asks for the period and the filters every figure is scoped by, and keeps them in the URL', async () => {
    const user = userEvent.setup()
    render(<AnalyticsPage />)
    await opened()
    expect(lastUrl()).toBe('/api/portal/analytics?range=30d')

    await user.click(screen.getByRole('radio', { name: '7 days' }))
    await waitFor(() => expect(lastUrl()).toBe('/api/portal/analytics?range=7d'))

    await user.selectOptions(screen.getByRole('combobox', { name: 'Show only' }), 'device:mobile')
    await waitFor(() => expect(lastUrl()).toBe('/api/portal/analytics?range=7d&f=device%3Amobile'))
    expect(window.location.search).toBe('?range=7d&f=device%3Amobile')

    await user.click(screen.getByRole('checkbox', { name: /Include our own visits/ }))
    await waitFor(() => expect(lastUrl()).toContain('internal=1'))
  })

  it('narrows the page to a segment from a breakdown row', async () => {
    const user = userEvent.setup()
    render(<AnalyticsPage />)
    await opened()
    await user.click(screen.getByRole('tab', { name: 'People' }))
    await user.click(screen.getByRole('radio', { name: 'Devices' }))
    await user.click(screen.getByRole('button', { name: 'Show only device: Computer' }))
    await waitFor(() => expect(lastUrl()).toContain('f=device%3Adesktop'))
  })

  it('reads a breakdown on the measure picked, against everyone', async () => {
    const user = userEvent.setup()
    render(<AnalyticsPage />)
    await opened()
    await user.click(screen.getByRole('tab', { name: 'People' }))
    await user.click(screen.getByRole('radio', { name: 'Devices' }))
    await user.click(screen.getByRole('radio', { name: 'Bought' }))
    // Phones: one starter, who bought. Computers: one starter, who didn't. Everyone: one in two.
    // Device, system and browser: each says what it measures and everyone's rate.
    expect(screen.getAllByText(/Bought, of those who started\. Everyone: 50%/)).toHaveLength(3)
    expect(screen.getByRole('img', { name: 'Phone: 100%, against 50% for everyone' })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Computer: 0%, against 50% for everyone' })).toBeInTheDocument()
  })

  it('puts the email test’s two groups side by side, drop-offs and orders', async () => {
    const user = userEvent.setup()
    render(<AnalyticsPage />)
    await opened()
    expect(screen.getByRole('button', { name: 'Compare the groups' })).toBeInTheDocument()
    await user.click(screen.getByRole('tab', { name: 'Tests' }))
    const test = document.querySelector('[data-compare="email"]') as HTMLElement
    expect(test).toHaveTextContent('On · 25% asked')
    expect(test).toHaveTextContent('120 reached it')
    expect(test).toHaveTextContent('360 reached it')

    // Still with us: 6 of 120 asked ordered (5.0%), 20 of 360 straight to it (5.6%).
    const ordered = test.querySelector('[data-compare-step="Ordered"]') as HTMLElement
    expect(within(ordered).getByRole('img', { name: 'Asked, Ordered: 5.0%, 6 visits' })).toBeInTheDocument()
    expect(within(ordered).getByRole('img', { name: 'Straight to it, Ordered: 5.6%, 20 visits' })).toBeInTheDocument()
    expect(ordered).toHaveTextContent('0.6 points lower than straight to it')

    // Lost at each step: the gate loses a quarter of those asked; the others weren't asked.
    await user.click(within(test).getByRole('radio', { name: /Lost at each step/ }))
    const gate = test.querySelector('[data-compare-step="Gave an email"]') as HTMLElement
    expect(gate).toHaveTextContent('25% left · 30')
    expect(gate).toHaveTextContent('Not asked')

    const brought = document.querySelector('[data-brought-in]') as HTMLElement
    expect(within(brought).getByRole('row', { name: /Money per visit/ })).toHaveTextContent('£2.50£2.50')
    expect(within(brought).getByRole('row', { name: /Ordered later/ })).toHaveTextContent('2')
    expect(document.querySelector('[data-emails-given]')?.textContent).toMatch(/^90 emails given in this period, 30 with news and offers ticked\./)
  })

  it('says so, rather than showing zeros, when a request fails', async () => {
    fetchMock.mockImplementation(() => Promise.resolve({ ok: false, json: () => Promise.resolve({}) }))
    await act(async () => {
      render(<AnalyticsPage />)
    })
    expect(await screen.findByText(/Could not load the analytics/)).toBeInTheDocument()
  })
})

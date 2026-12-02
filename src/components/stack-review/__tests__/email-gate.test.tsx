import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import axe from 'axe-core'
import { Act4Reveal } from '@/components/scroll/Act4Reveal'
import { resetQuizArm, setQuizArm } from '@/lib/experiments/client'
import { funnel } from '@/lib/analytics/quiz'

/*
 * The page under Act4Reveal is the whole results page; here it stands in as a
 * marker, so the test can see whether the stack showed.
 */
jest.mock('@/components/stack-review/StackReviewPage', () => ({
  StackReviewPage: () => <div data-testid="stack">your stack</div>,
}))

/**
 * The email test's gate, in front of the results: the asked group gives an
 * email before the stack shows (no way past without one); the open group sees
 * it straight away; and each visit's group is logged once.
 */

const fetchMock = jest.fn()

beforeEach(() => {
  localStorage.clear()
  resetQuizArm()
  fetchMock.mockReset()
  fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => ({ ok: true }) })
  ;(global as unknown as { fetch: typeof fetch }).fetch = fetchMock as unknown as typeof fetch
})

afterEach(() => jest.restoreAllMocks())

/** The gate's own requests, not the analytics beacons that share fetch. */
const gateCalls = () => fetchMock.mock.calls.filter(([url]) => url === '/api/stack-email')

const inGroup = (emailGate: 'asked' | 'open' | null) => act(() => setQuizArm({ arm: 'v1', emailGate }))

describe('the asked group', () => {
  it('asks for an email first, and shows nothing of the stack', () => {
    inGroup('asked')
    render(<Act4Reveal reducedMotion />)
    expect(screen.getByRole('heading', { name: 'Pop your email in to see it' })).toBeInTheDocument()
    expect(screen.queryByTestId('stack')).toBeNull()
    // News and offers is its own box, unticked.
    expect(screen.getByRole('checkbox')).not.toBeChecked()
  })

  it('won’t go past without a real address', () => {
    inGroup('asked')
    render(<Act4Reveal reducedMotion />)
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'not an email' } })
    fireEvent.click(screen.getByRole('button', { name: 'Show my stack' }))
    expect(screen.getByRole('alert')).toHaveTextContent('doesn’t look like an email')
    expect(screen.queryByTestId('stack')).toBeNull()
    expect(gateCalls()).toHaveLength(0)
  })

  it('shows the stack once an email is given, sends what it should, and doesn’t ask again on this device', async () => {
    inGroup('asked')
    const gaveEmail = jest.spyOn(funnel, 'stackEmail')
    const { unmount } = render(<Act4Reveal reducedMotion />)
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'Jamie@Example.com' } })
    fireEvent.click(screen.getByRole('checkbox'))
    fireEvent.click(screen.getByRole('button', { name: 'Show my stack' }))
    await waitFor(() => expect(screen.getByTestId('stack')).toBeInTheDocument())
    const [, init] = gateCalls()[0]
    expect(JSON.parse(init.body)).toMatchObject({ email: 'jamie@example.com', marketingOptIn: true, quiz: 'quiz' })
    expect(gaveEmail).toHaveBeenCalledTimes(1)
    unmount()
    render(<Act4Reveal reducedMotion />)
    expect(screen.getByTestId('stack')).toBeInTheDocument()
  })

  it('says so when it can’t save, and stays on the gate', async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 500, json: async () => ({}) })
    inGroup('asked')
    render(<Act4Reveal reducedMotion />)
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'jamie@example.com' } })
    fireEvent.click(screen.getByRole('button', { name: 'Show my stack' }))
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('couldn’t save'))
    expect(screen.queryByTestId('stack')).toBeNull()
  })

  it('passes axe', async () => {
    inGroup('asked')
    const { container } = render(<Act4Reveal reducedMotion />)
    const result = await axe.run(container, { rules: { 'color-contrast': { enabled: false }, region: { enabled: false } } })
    expect(result.violations.map((v) => v.id)).toEqual([])
  })
})

describe('the open group, and no test', () => {
  it('shows the stack straight away, and logs the group once', () => {
    inGroup('open')
    const logged = jest.spyOn(funnel, 'stackGate')
    render(<Act4Reveal reducedMotion />)
    expect(screen.getByTestId('stack')).toBeInTheDocument()
    expect(logged).toHaveBeenCalledWith('open')
    expect(logged).toHaveBeenCalledTimes(1)
  })

  it('logs nothing while the test is off', () => {
    inGroup(null)
    const logged = jest.spyOn(funnel, 'stackGate')
    render(<Act4Reveal reducedMotion />)
    expect(screen.getByTestId('stack')).toBeInTheDocument()
    expect(logged).not.toHaveBeenCalled()
  })

  it('leaves a visit out when its group wasn’t known as the results appeared', () => {
    // No config yet: a reload straight onto the results.
    const logged = jest.spyOn(funnel, 'stackGate')
    render(<Act4Reveal reducedMotion />)
    inGroup('asked')
    expect(screen.getByTestId('stack')).toBeInTheDocument()
    expect(logged).not.toHaveBeenCalled()
  })
})

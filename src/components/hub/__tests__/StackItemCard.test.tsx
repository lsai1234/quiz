import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { LineProgress, StackItemCard } from '../StackItemCard'
import { line, product } from '@/lib/changes/__tests__/fixtures'
import type { LinePhase, LineRecommendation } from '@/lib/feedback'

function rec(over: Partial<LineRecommendation> = {}): LineRecommendation {
  return {
    lineId: 'l1',
    productTitle: 'Whey A',
    slotTitle: 'Protein',
    basis: 'objective',
    onset: 'none',
    phase: 'unfelt',
    daysUntilFelt: 0,
    reason: 'A daily essential you won’t consciously feel.',
    statusLabel: 'Daily essential',
    statusIcon: 'check',
    statusTone: 'essential',
    ...over,
  }
}

function progress(recommendation: Partial<LineRecommendation>, over: Parameters<typeof line>[0] = {}) {
  const handlers = { onChange: jest.fn(), onMicroFeedback: jest.fn() }
  return { ...render(<LineProgress line={line(over)} recommendation={rec(recommendation)} {...handlers} />), ...handlers }
}

describe('a product in the list', () => {
  it('is one row: photo, name, when to take it and how much is left', async () => {
    const onManage = jest.fn()
    const { container } = render(<StackItemCard line={line()} product={product({ id: 'whey-a', title: 'Whey A' })} name="Whey" when="7:30am" daysLeft={12} onManage={onManage} />)
    // The catalogue has no photos in test, so this is the drawn fallback: something is there.
    expect(container.querySelector('svg')).not.toBeNull()
    const row = screen.getByRole('button')
    expect(row).toHaveTextContent('Whey')
    expect(row).toHaveTextContent('7:30am')
    expect(row).toHaveTextContent('12 days left')
    await userEvent.setup().click(row)
    expect(onManage).toHaveBeenCalledWith('l1')
  })

  it('says when it comes, until the first one has', () => {
    render(<StackItemCard line={line()} next="2027-01-25T06:00:00.000Z" onManage={jest.fn()} />)
    expect(screen.getByRole('button')).toHaveTextContent(/Comes .*25 Jan/)
  })

  it('survives a product the catalogue knows nothing about', () => {
    // Lines outlive catalogue entries. A missing product must cost the photo, not the row.
    render(<StackItemCard line={line()} onManage={jest.fn()} />)
    expect(screen.getByText('Whey A')).toBeInTheDocument()
  })
})

describe('how it’s going, in its sheet', () => {
  it('renders in every phase without falling over', () => {
    const phases: LinePhase[] = ['unfelt', 'too-early', 'working', 'review', 'check']
    for (const phase of phases) {
      const { unmount } = progress({ phase, ...(phase === 'too-early' ? { progress: { weeksElapsed: 1, weeksTotal: 3, pct: 0.33 }, statusTone: 'building' as const } : {}) })
      unmount()
    }
  })

  it('offers a better fit when a product is not landing', async () => {
    const { onChange } = progress({ phase: 'review', statusTone: 'review', statusLabel: 'Not landing — let’s adjust', statusIcon: 'alert-triangle' })
    await userEvent.setup().click(screen.getByRole('button', { name: /find a better fit/i }))
    expect(onChange).toHaveBeenCalledWith('l1')
  })

  it('logs a rating on the 1–5 scale', async () => {
    // `working` on a felt slot is what opens the inline check-in.
    const { onMicroFeedback } = progress({ phase: 'working', statusTone: 'good', statusIcon: 'bolt' }, { stackSlot: 'energy', slotTitle: 'Energy' })
    await userEvent.setup().click(within(screen.getByRole('radiogroup')).getByRole('radio', { name: '5 out of 5' }))
    expect(onMicroFeedback).toHaveBeenCalledWith('energy', 5)
    expect(screen.getByText(/thanks, logged/i)).toBeInTheDocument()
  })
})

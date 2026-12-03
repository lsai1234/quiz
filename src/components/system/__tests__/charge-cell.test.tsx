import { render, screen } from '@testing-library/react'
import { ChargeCell } from '../ChargeCell'

/** The cell is a real progressbar, counted in steps, unless it's only a picture. */
describe('ChargeCell', () => {
  it('is a progressbar named by its label, counted in steps', () => {
    render(<ChargeCell total={4} lit={2} pouring label="Setting up your hub" valueText="Step 3 of 4: your week" />)
    const bar = screen.getByRole('progressbar', { name: 'Setting up your hub' })
    expect(bar).toHaveAttribute('aria-valuenow', '2')
    expect(bar).toHaveAttribute('aria-valuemax', '4')
    expect(bar).toHaveAttribute('aria-valuetext', 'Step 3 of 4: your week')
  })

  it('draws a bar per step: the done ones lit, the one in hand pouring', () => {
    const { container } = render(<ChargeCell total={4} lit={1} pouring label="x" />)
    const states = [...container.querySelectorAll('.system-cell-bar')].map((b) => b.getAttribute('data-state'))
    expect(states).toEqual(['lit', 'pouring', 'empty', 'empty'])
  })

  it('is charged only when every bar is full', () => {
    const { container, rerender } = render(<ChargeCell total={3} lit={2} charged label="x" />)
    expect(container.querySelector('.system-cell')).toHaveAttribute('data-charged', 'false')
    rerender(<ChargeCell total={3} lit={3} charged label="x" />)
    expect(container.querySelector('.system-cell')).toHaveAttribute('data-charged', 'true')
  })

  it('keeps its count in range', () => {
    render(<ChargeCell total={3} lit={9} label="x" />)
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '3')
  })

  it('as a picture, has no role and is hidden from screen readers', () => {
    const { container } = render(<ChargeCell total={3} lit={0} label="x" decorative />)
    expect(screen.queryByRole('progressbar')).toBeNull()
    expect(container.querySelector('.system-cell')).toHaveAttribute('aria-hidden', 'true')
  })
})

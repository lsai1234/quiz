import { act, render } from '@testing-library/react'
import { useState } from 'react'
import { BackStep, useBackStep } from '../useBackStep'

const settle = () => act(() => new Promise((r) => setTimeout(r, 40)))
const back = async () => {
  await act(async () => window.history.back())
  await settle()
}

function Sheet({ on, onBack }: { on: boolean; onBack: () => void }) {
  useBackStep(on, onBack)
  return null
}

function Steps() {
  const [at, setAt] = useState(0)
  return (
    <>
      <button onClick={() => setAt(at + 1)}>next</button>
      <output>{at}</output>
      {Array.from({ length: at }, (_, k) => (
        <BackStep key={k} onBack={() => setAt(k)} />
      ))}
    </>
  )
}

describe('useBackStep', () => {
  it('closes on back, and the router never sees it', async () => {
    const router = jest.fn()
    window.addEventListener('popstate', router)
    const onBack = jest.fn()
    const { rerender } = render(<Sheet on onBack={onBack} />)
    await back()
    expect(onBack).toHaveBeenCalledTimes(1)
    expect(router).not.toHaveBeenCalled()
    rerender(<Sheet on={false} onBack={onBack} />)
    await settle()
    window.removeEventListener('popstate', router)
  })

  it('takes its entry off quietly when closed another way', async () => {
    const start = window.history.state
    const onBack = jest.fn()
    const { rerender } = render(<Sheet on onBack={onBack} />)
    expect(window.history.state).toMatchObject({ chrgdBack: true })
    rerender(<Sheet on={false} onBack={onBack} />)
    await settle()
    expect(onBack).not.toHaveBeenCalled()
    expect(window.history.state).toEqual(start)
  })

  it('goes back one step at a time', async () => {
    const { getByText, getByRole } = render(<Steps />)
    act(() => getByText('next').click())
    act(() => getByText('next').click())
    expect(getByRole('status').textContent).toBe('2')
    await back()
    expect(getByRole('status').textContent).toBe('1')
    await back()
    expect(getByRole('status').textContent).toBe('0')
  })
})

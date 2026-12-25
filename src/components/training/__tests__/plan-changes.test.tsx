import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import axe from 'axe-core'
import { ChangePlanSheet } from '../ChangePlanSheet'
import { SessionSheet } from '../SessionSheet'
import { newPlan, trainerEdit } from '@/lib/training/edit'
import { logChange } from '@/lib/training/changes'
import { exerciseById } from '@/lib/training/library'
import type { StrengthSession, TrainingPlan, TrainingPrefs } from '@/lib/training/types'

/**
 * Plan changes, on screen: a Swap on every exercise; a change that builds a new
 * week, or would replace what the member or their trainer chose, says so and
 * waits for a yes; and "What's changed" lists every change and who made it.
 */

jest.mock('@/hooks/useOfferSettings', () => ({ useOfferSettings: () => ({ settings: { trainer: { on: false } }, ready: true }) }))

const base: TrainingPrefs = { days: [0, 2, 4], minutes: 45, focus: 'muscle', split: 'auto', equipment: 'gym', experience: 'some', avoid: [], activities: [], trainAt: null }
const NOW = new Date('2026-11-04T09:00:00Z')
const strength = (p: TrainingPlan) => p.sessions.filter((s): s is StrengthSession => s.type === 'strength')

/** A plan the trainer changed, with that change in "What's changed". */
function withTrainerChange(): { plan: TrainingPlan; changed: string } {
  let plan = newPlan('u1', base, NOW, 0)
  const s = strength(plan)[0]
  const changed = s.exercises[0].id
  plan = trainerEdit(plan, { sessionId: s.id, exerciseId: changed, sets: 4 }, { name: 'Sam', reason: 'More volume', at: NOW.toISOString() }, NOW)!
  plan = logChange(plan, { by: 'trainer', name: 'Sam', text: `Changed ${exerciseById(changed)!.name}: More volume` }, NOW)
  return { plan, changed: exerciseById(changed)!.name }
}

const act = () => jest.fn().mockResolvedValue(true)

describe('changing the plan', () => {
  it('a new split says what it does, and what of the trainer’s goes, before anything changes', async () => {
    const { plan, changed } = withTrainerChange()
    const doIt = act()
    render(<ChangePlanSheet plan={plan} act={doIt} busy={null} error={null} onClose={jest.fn()} />)
    fireEvent.click(screen.getByRole('radio', { name: /Upper and lower/ }))
    fireEvent.click(screen.getByRole('button', { name: /^Save/ }))
    const confirm = screen.getByRole('alertdialog')
    expect(confirm).toHaveTextContent('This builds you a new week')
    expect(within(confirm).getByText(new RegExp(`${changed}, which Sam chose for you`))).toBeInTheDocument()
    expect(doIt).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Keep my week as it is' }))
    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(doIt).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: /^Save/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Build my new week' }))
    await waitFor(() => expect(doIt).toHaveBeenCalledWith({ action: 'prefs', patch: { split: 'upper-lower' } }))
  })

  it('a change that keeps the exercises just saves, and says so first', async () => {
    const doIt = act()
    render(<ChangePlanSheet plan={newPlan('u1', base, NOW, 0)} act={doIt} busy={null} error={null} onClose={jest.fn()} />)
    fireEvent.click(screen.getByRole('radio', { name: /^60/ }))
    expect(document.querySelector('[data-save-impact]')).toHaveTextContent('Your exercises stay')
    fireEvent.click(screen.getByRole('button', { name: /^Save/ }))
    await waitFor(() => expect(doIt).toHaveBeenCalledWith({ action: 'prefs', patch: { minutes: 60 } }))
    expect(screen.queryByRole('alertdialog')).toBeNull()
  })

  it('rebuilding the week and starting again both ask first', async () => {
    const doIt = act()
    render(<ChangePlanSheet plan={newPlan('u1', base, NOW, 0)} act={doIt} busy={null} error={null} onClose={jest.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Rebuild the whole week' }))
    expect(screen.getByRole('alertdialog')).toHaveTextContent('This builds you a new week')
    expect(doIt).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Keep my week as it is' }))
    fireEvent.click(document.querySelector('[data-start-again]')!)
    expect(screen.getByRole('alertdialog')).toHaveTextContent('Start again from scratch?')
    fireEvent.click(screen.getByRole('button', { name: 'Start again' }))
    await waitFor(() => expect(doIt).toHaveBeenCalledWith({ action: 'reset' }))
  })

  it('lists what’s changed, and who made it', async () => {
    const { plan } = withTrainerChange()
    const { container } = render(<ChangePlanSheet plan={plan} act={act()} busy={null} error={null} onClose={jest.fn()} />)
    expect(document.querySelector('[data-whats-changed]')).toHaveTextContent('Sam: Changed')
    const result = await axe.run(container, { rules: { 'color-contrast': { enabled: false }, region: { enabled: false } } })
    expect(result.violations.map((v) => v.id)).toEqual([])
  })
})

describe('swapping an exercise', () => {
  it('opens on the same movement first, then the whole library, and swaps in one tap', async () => {
    const plan = newPlan('u1', base, NOW, 0)
    const session = strength(plan)[0]
    const first = session.exercises[0].id
    const doIt = act()
    render(<SessionSheet onMove={() => {}} session={session} plan={plan} prefs={plan.prefs} tutorials={{}} act={doIt} busy={null} onClose={jest.fn()} />)
    fireEvent.click(document.querySelector(`[data-swap-open="${first}"]`) as HTMLElement)
    const same = screen.getByRole('heading', { name: 'The same movement' }).parentElement as HTMLElement
    expect(within(same).getAllByRole('button', { name: /^Swap to / }).length).toBeGreaterThan(0)
    // Nothing already in the session is offered again.
    for (const p of session.exercises) expect(document.querySelector(`[data-pick="${p.id}"]`)).toBeNull()
    fireEvent.click(within(same).getAllByRole('button', { name: /^Swap to / })[0])
    await waitFor(() => expect(doIt).toHaveBeenCalledWith(expect.objectContaining({ action: 'swap', sessionId: session.id, from: first })))
  })

  it('takes one they type, when the library hasn’t got it', async () => {
    const plan = newPlan('u1', base, NOW, 0)
    const session = strength(plan)[0]
    const doIt = act()
    render(<SessionSheet onMove={() => {}} session={session} plan={plan} prefs={plan.prefs} tutorials={{}} act={doIt} busy={null} onClose={jest.fn()} />)
    fireEvent.click(document.querySelector('[data-add-exercise]') as HTMLElement)
    fireEvent.change(screen.getByLabelText('Search, or type your own'), { target: { value: 'Sled <push>' } })
    fireEvent.click(document.querySelector('[data-own-exercise-add]') as HTMLElement)
    await waitFor(() => expect(doIt).toHaveBeenCalledWith({ action: 'custom-exercise', name: 'Sled push', unit: 'reps', sessionId: session.id }))
  })
})

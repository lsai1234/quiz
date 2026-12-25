import { act, fireEvent, render, screen } from '@testing-library/react'
import { Act4Reveal } from '@/components/scroll/Act4Reveal'
import { useQuizStore } from '@/lib/store'

jest.mock('@/components/stack-review/StackReviewPage', () => ({
  StackReviewPage: () => <div id="scene-plan">plan</div>,
}))

describe('Act4Reveal', () => {
  /*
   * The shell: the top bar, and the light page the box sits on. The page itself
   * is StackReviewPage's, checked in `you-scene.test.tsx` and `offer-page.test.tsx`.
   */
  afterEach(() => act(() => useQuizStore.setState({ identity: null })))

  it('has one bar: the logo home, and the way back to their answers', () => {
    const back = jest.fn()
    render(<Act4Reveal reducedMotion onChangeAnswers={back} />)
    expect(screen.getByRole('link', { name: 'getCHRGD' })).toHaveAttribute('href', '/')
    fireEvent.click(screen.getByRole('button', { name: 'Change my answers' }))
    expect(back).toHaveBeenCalled()
    expect(document.querySelector('[data-scene-rail]')).toBeNull()
  })

  it('keeps the dark bar clear of the foot of the page', () => {
    render(<Act4Reveal reducedMotion />)
    expect(document.querySelector('[data-reveal-shell]')!.className).toContain('safe-area-inset-bottom')
  })

  it('renders without an AI identity', () => {
    // It used to render nothing until /api/generate-identity had answered.
    act(() => useQuizStore.setState({ identity: null }))
    render(<Act4Reveal reducedMotion />)
    expect(document.querySelector('[data-reveal-shell]')).not.toBeNull()
    expect(screen.getByText('plan')).toBeInTheDocument()
  })

  it('shows nothing from an identity that is still in the store', () => {
    // A consult still sets one. The reveal does not read it.
    act(() => useQuizStore.setState({
      identity: {
        name: 'Test Identity',
        archetype: 'Test archetype',
        description: 'Test description.',
        focusAreas: ['Sleep'],
        routineFitScore: 80,
      },
    }))
    render(<Act4Reveal reducedMotion />)
    for (const text of ['Test Identity', 'Test archetype', 'Test description.', 'Routine fit', 'Fully charged']) {
      expect(screen.queryByText(text)).not.toBeInTheDocument()
    }
  })
})

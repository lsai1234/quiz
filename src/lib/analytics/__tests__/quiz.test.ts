import { funnel } from '../quiz'

// Mock only the transport so we can assert the event contract (names + props)
// without touching sendBeacon; the real event-name constants come through
// requireActual so the "registered names" check is meaningful.
jest.mock('../events', () => {
  const actual = jest.requireActual('../events')
  return { ...actual, track: jest.fn() }
})
import { track, QUIZ_EVENTS, SHOP_EVENTS } from '../events'

const mockTrack = track as jest.Mock

describe('funnel', () => {
  beforeEach(() => mockTrack.mockClear())

  it('drops a null track to undefined (never serialises "null")', () => {
    funnel.start({ track: null })
    expect(mockTrack).toHaveBeenCalledWith('quiz_start', { track: undefined })
  })

  it('stepView carries the full timing context', () => {
    funnel.stepView({ stepId: 'goals', index: 0, total: 8, track: 'performance' })
    expect(mockTrack).toHaveBeenCalledWith('quiz_step_view', {
      stepId: 'goals', index: 0, total: 8, track: 'performance',
    })
  })

  it('stepComplete carries time-on-question', () => {
    funnel.stepComplete({ stepId: 'diet', index: 3, msOnStep: 1200 })
    expect(mockTrack).toHaveBeenCalledWith('quiz_step_complete', { stepId: 'diet', index: 3, msOnStep: 1200 })
  })

  it('aiSteer records a discarded steer as well as a used one', () => {
    funnel.aiSteer({ used: false, latencyMs: 2500, reason: 'timeout' })
    expect(mockTrack).toHaveBeenCalledWith('quiz_ai_steer', {
      used: false, latencyMs: 2500, reason: 'timeout', applied: undefined,
    })
  })

  it('stepBack distinguishes back vs edit-jump', () => {
    funnel.stepBack({ from: 'review', to: 'goals', via: 'edit' })
    expect(mockTrack).toHaveBeenCalledWith('quiz_step_back', { from: 'review', to: 'goals', via: 'edit' })
  })

  it('complete drops nullish budget/primaryGoal/track', () => {
    funnel.complete({ track: 'wellbeing', goalCount: 2, primaryGoal: undefined, budget: null, msTotal: 5000 })
    expect(mockTrack).toHaveBeenCalledWith('quiz_complete', {
      track: 'wellbeing', goalCount: 2, primaryGoal: undefined, budget: undefined, msTotal: 5000,
    })
  })

  it('checkout start reuses the shop name but tags source: quiz', () => {
    funnel.checkoutStart({ plan: 'subscription', total: 60 })
    expect(mockTrack).toHaveBeenCalledWith('checkout_start', { plan: 'subscription', total: 60, source: 'quiz' })
  })

  it('does not emit a pre-payment success event', () => {
    // `checkout_success` fired before the member had paid; the server-verified
    // `purchase` event on /order/confirmation replaces it.
    expect('checkoutSuccess' in funnel).toBe(false)
  })

  it('reports the age band and sex, and says "unspecified" rather than nothing', () => {
    funnel.profile({ ageBracket: '35-44', gender: null })
    expect(mockTrack).toHaveBeenLastCalledWith('quiz_profile', { ageBracket: '35-44', gender: 'unspecified' })
    funnel.profile({ ageBracket: null, gender: 'male' })
    expect(mockTrack).toHaveBeenLastCalledWith('quiz_profile', { ageBracket: 'unspecified', gender: 'male' })
  })

  it('every wrapper emits a registered event, and every quiz event is covered', () => {
    const known = new Set<string>([...QUIZ_EVENTS, ...SHOP_EVENTS])
    funnel.start({ track: null })
    funnel.stepView({ stepId: 'goals', index: 0, total: 8, track: null })
    funnel.stepComplete({ stepId: 'goals', index: 0, msOnStep: 1 })
    funnel.stepBack({ from: 'diet', to: 'supps', via: 'back' })
    funnel.subView({ subId: 'x', parentStepId: 'type' })
    funnel.subAnswer({ subId: 'x', parentStepId: 'type', optionId: 'y' })
    funnel.deepDiveOffer()
    funnel.deepDiveAccept()
    funnel.complete({ track: null, goalCount: 1, budget: null, msTotal: 1 })
    funnel.abandon({ lastStepId: 'diet', index: 3, msTotal: 1 })
    funnel.stackGate('asked')
    funnel.stackEmail()
    funnel.revealView({ slotCount: 3, oneOff: 40, sub: 30, plan: 'oneoff' })
    funnel.stackSwap({ slotId: 's', to: 'p' })
    funnel.stackAdd({ productId: 'p' })
    funnel.stackRemove({ slotId: 's' })
    funnel.checkoutStart({ plan: 'oneoff', total: 40 })
    funnel.aiSteer({ used: true, latencyMs: 900, reason: 'ok', applied: 'both' })
    funnel.driverResolved({ driverId: 'sleep-debt', confidence: 0.8 })
    funnel.earlyExit({ askedCount: 7, budget: 10 })
    funnel.proteinCheck({ door: 'described', verdict: 'big-gap', gapBand: '25-50', portions: 'bigger', msOnStep: 18_000 })
    funnel.profile({ ageBracket: '25-34', gender: 'female' })

    const emitted = new Set(mockTrack.mock.calls.map((c) => c[0] as string))
    // All emitted names are registered (guards typos + missing route registration).
    for (const name of emitted) expect(known.has(name)).toBe(true)
    // Every declared quiz event is actually emitted by some wrapper (coverage).
    for (const e of QUIZ_EVENTS) expect(emitted.has(e)).toBe(true)
  })
})

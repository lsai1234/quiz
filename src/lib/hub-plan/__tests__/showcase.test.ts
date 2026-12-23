import { BANNER_SEED, BANNER_WEEKS, DAY_COUNTS, HUB_SHOW_COPY, hubViews, showcaseDay, showcasePrefs } from '../showcase'
import { sessionMinutes, strengthWeek } from '@/lib/training/generate'
import { DEFAULT_OFFER } from '@/lib/offer/settings'

describe('the hub, shown', () => {
  it('the banner’s weeks are the ones the plan builder makes', () => {
    const built = Object.fromEntries(
      DAY_COUNTS.map((n) => [n, strengthWeek(showcasePrefs(n, 'muscle', 'gym'), BANNER_SEED).map((s) => ({ day: s.day, template: s.template, minutes: sessionMinutes(s), moves: s.exercises.length }))]),
    )
    expect(BANNER_WEEKS).toEqual(built)
  })

  it('shows a scene only while its feature is on', () => {
    const off = { ...DEFAULT_OFFER, services: { ...DEFAULT_OFFER.services, training: false, trainer: false } }
    expect(hubViews(off)).toEqual(['day'])
    const on = { ...DEFAULT_OFFER, services: { ...DEFAULT_OFFER.services, training: true, trainer: true }, trainer: { ...DEFAULT_OFFER.trainer, name: 'Jack' } }
    expect(hubViews(on)).toEqual(['plan', 'day', 'trainer'])
    expect(showcaseDay(false).some((i) => i.training)).toBe(false)
  })

  it('says nothing that presses or claims', () => {
    const words = Object.values(HUB_SHOW_COPY)
      .map((v) => (typeof v === 'function' ? (v as (...a: unknown[]) => string)(3, 3, 3) : v))
      .join(' ')
      .toLowerCase()
    for (const bad of ['hurry', 'last chance', 'limited', 'now or', 'boost', 'improve', 'prevent', 'cure', 'better sleep', 'guarantee']) expect(words).not.toContain(bad)
  })
})

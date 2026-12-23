import { readProfile, trainerFacts } from '../facts'
import { normaliseTrainer } from '@/lib/offer/settings'

describe('the trainer at a glance', () => {
  it('reads a figure and what it is for, a line each, and drops anything else', () => {
    expect(trainerFacts('Under 20 min | 5K\n\nno figure\n | half\nUnder 4 hrs|Marathon')).toEqual([
      { figure: 'Under 20 min', what: '5K' },
      { figure: 'Under 4 hrs', what: 'Marathon' },
    ])
    expect(trainerFacts(null)).toEqual([])
  })

  it('turns the first-person notes into the breakdown, and leaves any other profile alone', () => {
    const t = normaliseTrainer({ name: 'Jack', bio: 'I run a 5K in under 20 minutes, a half marathon in about 1 hour 30 and a marathon in under 4 hours.' })
    expect(t.bio).not.toMatch(/\bI\b/)
    expect(trainerFacts(t.facts)).toHaveLength(3)
    // Saving it again changes nothing.
    expect(normaliseTrainer(t)).toEqual(t)
    expect(readProfile('Lifts, mostly.', '')).toEqual({ bio: 'Lifts, mostly.', facts: '' })
  })
})

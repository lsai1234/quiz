import { BANNER_EXAMPLES, BANNER_GOALS, bannerDoors, dayX, dotWaves, hhmm, pickDots, placeLabels } from '../quiz-banner'
import { CONSULT_START_HREF, startGoalFrom, startGoalHref, wantsConsult } from '@/lib/quiz-start-goal'

/* A label's width as the banner draws it: "07:30 Creatine" in 12–13px Inter,
   padded, with a 36px capsule beside it on a wide screen. Generous on purpose:
   if these clear, the real ones (narrower) clear too. */
const labelWidth = (hour: number, name: string, wide: boolean) => (hhmm(hour).length + 1 + name.length) * (wide ? 7.6 : 7.1) + 8 + (wide ? 43 : 0)

describe('the quiz banner', () => {
  describe('labels on the day line', () => {
    // A phone's scene (390 wide, less gutters, the bottle and its gap) and a laptop's.
    for (const [screen, width, wide] of [['phone', 270, false], ['laptop', 600, true]] as const) {
      for (const ex of BANNER_EXAMPLES) {
        it(`never overlap for ${ex.who} on a ${screen}`, () => {
          const items = ex.day.map(([h, name]) => ({ x: dayX(h, width), w: labelWidth(h, name, wide) }))
          const placed = placeLabels(items, width)
          for (let i = 0; i < placed.length; i++) {
            for (let j = i + 1; j < placed.length; j++) {
              if (placed[i].row !== placed[j].row) continue
              const [a, b] = [placed[i], placed[j]].sort((p, q) => p.start - q.start)
              const aw = items[placed.indexOf(a)].w
              expect(a.start + aw).toBeLessThanOrEqual(b.start)
            }
          }
          // And stay inside the line, give or take the hang past an end point.
          placed.forEach((p, i) => {
            expect(p.start).toBeGreaterThanOrEqual(-8)
            expect(p.start + items[i].w).toBeLessThanOrEqual(width + 8)
          })
        })
      }
    }

    // A stem climbs from its point to its own label: it must not run up through
    // another label on the way (Priya's 6:00 and 7:30 sit almost on top of each other).
    for (const [screen, width, wide] of [['phone', 230, false], ['phone', 270, false], ['laptop', 600, true]] as const) {
      for (const ex of BANNER_EXAMPLES) {
        it(`keeps every stem clear of the other labels for ${ex.who} on a ${screen} (${width})`, () => {
          const items = ex.day.map(([h, name]) => ({ x: dayX(h, width), w: labelWidth(h, name, wide) }))
          const placed = placeLabels(items, width)
          placed.forEach((label, i) => {
            items.forEach((point, j) => {
              if (i === j || placed[j].row <= label.row) return
              const runsThrough = point.x >= label.start && point.x <= label.start + items[i].w
              expect({ stem: j, label: i, runsThrough }).toEqual({ stem: j, label: i, runsThrough: false })
            })
          })
        })
      }
    }

    it('puts a label on the row nearest the line when it fits', () => {
      expect(placeLabels([{ x: 50, w: 60 }, { x: 200, w: 60 }], 300).map((p) => p.row)).toEqual([0, 0])
    })

    it('moves two labels that would touch apart, without a stem through either', () => {
      const items = [{ x: 100, w: 80 }, { x: 130, w: 80 }]
      const [a, b] = placeLabels(items, 300)
      const touch = a.row === b.row && a.start < b.start + 80 + 10 && b.start < a.start + 80 + 10
      expect(touch).toBe(false)
      const through = (label: typeof a, x: number, stemRow: number) => stemRow > label.row && x >= label.start && x <= label.start + 80
      expect(through(a, 130, b.row) || through(b, 100, a.row)).toBe(false)
    })

    it('hangs labels at the ends inwards', () => {
      expect(placeLabels([{ x: 4, w: 80 }, { x: 296, w: 80 }], 300).map((p) => p.align)).toEqual(['l', 'r'])
    })
  })

  describe('the shop as dots', () => {
    it('switches off every dot but the picks, each exactly once', () => {
      for (let ex = 0; ex < BANNER_EXAMPLES.length; ex++) {
        const picks = pickDots(ex, 12, 5)
        expect(picks).toHaveLength(3)
        const waves = dotWaves(ex, 60, picks)
        const off = waves.flat()
        expect(off).toHaveLength(60 - picks.length)
        expect(new Set(off).size).toBe(off.length)
        picks.forEach((p) => expect(off).not.toContain(p))
      }
    })

    it('plays the same way every time', () => {
      expect(dotWaves(1, 60, pickDots(1, 12, 5))).toEqual(dotWaves(1, 60, pickDots(1, 12, 5)))
    })
  })

  it('only names products, never what they do', () => {
    const words = BANNER_EXAMPLES.flatMap((e) => [...e.said, e.phrase, ...e.day.map((d) => d[1])]).join(' ').toLowerCase()
    for (const claim of ['helps', 'boost', 'support', 'improve', 'sleep', 'immun', 'recover']) expect(words).not.toContain(claim)
  })

  it('offers goals the quiz will open with', () => {
    for (const g of BANNER_GOALS) {
      expect(startGoalFrom(new URL(startGoalHref(g.id), 'https://x.test').search)).toBe(g.id)
    }
  })
})

describe('a goal in the quiz link', () => {
  it('accepts every goal, by its public slug or the quiz’s own id', () => {
    expect(startGoalFrom('?goal=muscle')).toBe('muscle')
    expect(startGoalFrom('?ref=abc&goal=hydration')).toBe('hydration')
    expect(startGoalFrom('?goal=sleep')).toBe('sleep-better')
    expect(startGoalFrom('?goal=sleep-better')).toBe('sleep-better')
    expect(startGoalFrom('?goal=lean')).toBe('cutting')
  })

  it('ignores anything else', () => {
    expect(startGoalFrom('')).toBeNull()
    expect(startGoalFrom('?goal=world-peace')).toBeNull()
    expect(startGoalFrom('?goal=<script>')).toBeNull()
  })

  it('starts the quiz straight away from the shop banner', () => {
    expect(startGoalHref('muscle')).toBe('/quiz?goal=muscle&start=quiz')
    expect(startGoalHref('cutting')).toBe('/quiz?goal=lean&start=quiz')
  })
})

describe('the banner’s ways in', () => {
  it('a goal opens its own screen, the choice of quiz with the goal picked, whichever version the visitor is assigned', () => {
    for (const offer of ['quiz-only', 'both'] as const) {
      const doors = bannerDoors(offer)
      expect(doors.goalHref('muscle')).toBe('/quiz?goal=muscle')
      expect(doors.goalHref('cutting')).toBe('/quiz?goal=lean')
      // Never a version-specific link: `/quiz` serves the visitor's own arm.
      expect(doors.cta).toEqual({ label: 'Build my stack', href: '/quiz' })
      expect(doors.goalHref('muscle')).not.toMatch(/quizArm|start=/)
      expect(doors.side).toEqual({ label: 'More goals', href: '/quiz', consult: false })
    }
  })

  it('names both quizzes, each with its length, when the quiz page offers both', () => {
    expect(bannerDoors('both').eyebrow).toEqual(['Quick quiz · about 1 minute', 'or Amp Consult · 1 to 6 minutes'])
    expect(bannerDoors('quiz-only').eyebrow).toEqual(['Quick quiz · about 1 minute'])
  })

  it('sends every way in to the consult for a visitor whose front door it is', () => {
    const doors = bannerDoors('consult-only')
    expect(doors.cta).toEqual({ label: 'Start with Amp', href: CONSULT_START_HREF })
    expect(doors.goalHref('hydration')).toBe(CONSULT_START_HREF)
    expect(doors.side.href).toBe(CONSULT_START_HREF)
    expect(doors.eyebrow.join(' ')).toMatch(/Amp Consult/)
  })

  it('reads the consult start link, and nothing else, as asking for the consult', () => {
    expect(wantsConsult(new URL(CONSULT_START_HREF, 'https://x.test').search)).toBe(true)
    expect(wantsConsult('?start=quiz')).toBe(false)
    expect(wantsConsult('')).toBe(false)
  })
})

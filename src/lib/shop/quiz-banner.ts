import { GOALS_DATA } from '@/lib/quiz-goals'
import type { Goal } from '@/lib/types'
import type { IconName } from '@/components/ui/Icon'
import type { HeroOffer } from '@/lib/experiments/consult'
import { CONSULT_START_HREF } from '@/lib/quiz-start-goal'
import { goalLandingHref, goalSlugOf } from '@/lib/goals/setup'
import { AMP_CONSULT, QUICK_QUIZ, withLength } from '@/lib/entry-copy'

/**
 * The shop's quiz banner: what it shows and the arithmetic of laying it out.
 * Pure and DOM-free, so the parts that are easy to get subtly wrong (labels
 * that overlap, a dot that never switches off) are tested
 * (`__tests__/quiz-banner.test.ts`). The drawing is `ShopQuizStrip`.
 *
 * The examples are made up and the banner labels them as examples wherever
 * they appear. They describe a person's week, never their health, and name
 * products without saying what they do.
 */

export interface BannerExample {
  who: string
  /** Three answers, as the quiz would record them. */
  said: [string, string, string]
  /** How the title ends while this example plays: "A stack built around …". */
  phrase: string
  /** The stack: hour of the day (0–24), product, capsule render. */
  day: Array<[hour: number, name: string, capsule: string]>
}

export const BANNER_EXAMPLES: BannerExample[] = [
  {
    who: 'Sam',
    said: ['Lifts 4× a week', 'Vegan', 'Trains at 6pm'],
    phrase: 'your 6pm sessions.',
    day: [[7.5, 'Creatine', '/hero/capsule-1.webp'], [17, 'Electrolytes', '/hero/capsule-5.webp'], [19, 'Plant protein', '/hero/capsule-2.webp']],
  },
  {
    who: 'Priya',
    said: ['Runs 3× a week', 'No caffeine', 'Early starts'],
    phrase: 'your early runs.',
    day: [[6, 'Stim-free pre', '/hero/capsule-4.webp'], [7.5, 'Electrolytes', '/hero/capsule-5.webp'], [13, 'Multivitamin', '/hero/capsule-1.webp']],
  },
  {
    who: 'Jo',
    said: ['Desk job', 'Just the basics', 'Capsules'],
    phrase: 'your desk job.',
    day: [[8, 'Vitamin D3 + K2', '/hero/capsule-2.webp'], [13, 'Omega-3', '/hero/capsule-3.webp'], [21.5, 'Magnesium', '/hero/capsule-4.webp']],
  },
]

/** Where the title settles: the reader's own turn. */
export const BANNER_FINAL_PHRASE = 'you.'

/** The goals the banner's first question offers, labelled as the quiz labels them. */
const BANNER_GOAL_IDS: Array<[Goal, IconName]> = [['muscle', 'dumbbell'], ['cutting', 'flame'], ['energy', 'bolt'], ['hydration', 'droplet']]
export const BANNER_GOALS = BANNER_GOAL_IDS.map(([id, icon]) => ({
  id,
  icon,
  label: GOALS_DATA.find((g) => g.id === id)?.label ?? id,
}))

/** The day the line covers, 5am to 11pm. */
export const DAY_START = 5
export const DAY_END = 23

export const hhmm = (hour: number) => `${String(Math.floor(hour)).padStart(2, '0')}:${hour % 1 ? '30' : '00'}`

/** Where on a line `width` wide an hour falls. */
export function dayX(hour: number, width: number): number {
  return ((hour - DAY_START) / (DAY_END - DAY_START)) * width
}

export type LabelAlign = 'l' | 'c' | 'r'
export interface PlacedLabel {
  align: LabelAlign
  /** 0 is the row nearest the line. */
  row: number
  /** Left edge, for checking. */
  start: number
}

/** Rows above the line. Three products, three rows: there is always one free. */
export const LABEL_ROWS = 3

/**
 * Place one-line labels above points on the line so no two touch, and no
 * point's stem runs up through another point's label.
 *
 * A label sits centred over its point, or hangs from it to one side (`inset`
 * past the point, so it still reads as belonging to it); never past an end of
 * the line by more than that. It goes on one of three rows, and a stem climbs
 * from its point to its own label, so it crosses any label on a lower row that
 * sits over the point: two products close in time (Priya's 6:00 and 7:30) read
 * as a tangle of lines through words.
 *
 * So the labels are placed together rather than one at a time. Of every way to
 * put them (centred or hung either side, on each row: 729 ways for three, which
 * costs nothing to try), the one with no two touching, then the fewest stems
 * through a label, then the fewest labels hung to one side, then the labels
 * nearest the line. When nothing clears completely (a fourth product, a very
 * narrow line) the best of them still overlaps visibly rather than a label
 * vanishing.
 */
export function placeLabels(items: Array<{ x: number; w: number }>, width: number, gap = 10, inset = 8): PlacedLabel[] {
  type Option = { align: LabelAlign; start: number; end: number }
  const options: Option[][] = items.map(({ x, w }) => {
    const all: Option[] = [
      { align: 'c', start: x - w / 2, end: x + w / 2 },
      { align: 'l', start: x - inset, end: x - inset + w },
      { align: 'r', start: x + inset - w, end: x + inset },
    ]
    const fits = all.filter((o) => o.start >= -inset && o.end <= width + inset)
    // Too long for the line whichever way: hang it inwards from the nearer end.
    return fits.length ? fits : [x < width / 2 ? all[1] : all[2]]
  })
  const n = items.length
  const pick: Option[] = options.map((o) => o[0])
  const rows: number[] = new Array(n).fill(0)
  const cost = () => {
    let touching = 0
    let crossing = 0
    let hung = 0
    for (let i = 0; i < n; i++) {
      if (pick[i].align !== 'c' && options[i][0].align === 'c') hung++
      for (let j = 0; j < n; j++) {
        if (i === j) continue
        if (j > i && rows[i] === rows[j] && pick[i].start < pick[j].end + gap && pick[j].start < pick[i].end + gap) touching++
        // j's stem climbs past i's row when j's point sits under i's label.
        if (rows[j] > rows[i] && items[j].x >= pick[i].start && items[j].x <= pick[i].end) crossing++
      }
    }
    return touching * 10000 + crossing * 1000 + hung * 10 + rows.reduce((a, r) => a + r, 0)
  }
  let best = { cost: Infinity, pick: [...pick], rows: items.map((_, i) => Math.min(i, LABEL_ROWS - 1)) }
  const walk = (i: number) => {
    if (i === n) {
      const c = cost()
      if (c < best.cost) best = { cost: c, pick: [...pick], rows: [...rows] }
      return
    }
    for (const o of options[i]) {
      pick[i] = o
      for (let r = 0; r < LABEL_ROWS; r++) { rows[i] = r; walk(i + 1) }
    }
  }
  if (n <= 5) walk(0)
  return best.pick.map(({ align, start }, i) => ({ align, row: best.rows[i], start }))
}

/**
 * Which dots survive for each example, as (column, row) fractions of the
 * field, so the same few light up whatever size the field is drawn at.
 */
const PICKS: Array<Array<[number, number]>> = [
  [[0.18, 0.25], [0.55, 0.75], [0.86, 0.5]],
  [[0.1, 0.75], [0.42, 0.25], [0.78, 1]],
  [[0.3, 0.5], [0.62, 0], [0.95, 0.75]],
]

export function pickDots(example: number, cols: number, rows: number): number[] {
  const picks = PICKS[example % PICKS.length].map(([fc, fr]) => Math.round(fr * (rows - 1)) * cols + Math.round(fc * (cols - 1)))
  return [...new Set(picks)]
}

/**
 * The order the other dots switch off in: three waves, one per answer, the
 * last taking every dot that is left. Seeded, so an example always plays the
 * same way.
 */
export function dotWaves(example: number, count: number, picks: number[]): [number[], number[], number[]] {
  let seed = 97 * (example + 1) + 13
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const rest: number[] = []
  for (let i = 0; i < count; i++) if (!picks.includes(i)) rest.push(i)
  for (let i = rest.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1))
    ;[rest[i], rest[j]] = [rest[j], rest[i]]
  }
  const a = Math.floor(rest.length * 0.55)
  const b = Math.floor(rest.length * 0.86)
  return [rest.slice(0, a), rest.slice(a, b), rest.slice(b)]
}

/**
 * Where the banner's ways in go, for what the quiz page offers this visitor
 * (the hub's consult rollout, `heroOfferFor`).
 *
 *   both          the banner names both quizzes, each with its length, as
 *                 equals. "Build my stack" opens the chooser (`/quiz`), and a
 *                 goal opens that goal's own screen (`/quiz?goal=…`), where the
 *                 two are offered side by side with the goal already picked.
 *   quiz-only     the same ways in, naming only the quick quiz.
 *   consult-only  this visitor's front door is the consult (a split test, or
 *                 the consult for everyone), so every way in opens it. A goal
 *                 isn't carried in: the consult asks its own way.
 *
 * Which quiz opens (v1 or v2) is never decided here: `/quiz` serves whichever
 * the visitor is assigned, so the hub's v1/v2 split stays a fair comparison.
 */
export interface BannerDoors {
  /** The line above the title: each way in with its length. */
  eyebrow: string[]
  cta: { label: string; href: string }
  goalHref: (goal: Goal) => string
  side: { label: string; href: string; consult: boolean }
}

export function bannerDoors(offer: HeroOffer): BannerDoors {
  if (offer === 'consult-only') {
    return {
      eyebrow: [withLength(AMP_CONSULT)],
      cta: { label: 'Start with Amp', href: CONSULT_START_HREF },
      goalHref: () => CONSULT_START_HREF,
      side: { label: 'More goals', href: CONSULT_START_HREF, consult: true },
    }
  }
  return {
    eyebrow: offer === 'both' ? [withLength(QUICK_QUIZ), `or ${withLength(AMP_CONSULT)}`] : [withLength(QUICK_QUIZ)],
    cta: { label: 'Build my stack', href: '/quiz' },
    goalHref: (goal) => (goalSlugOf(goal) ? goalLandingHref(goalSlugOf(goal)!) : '/quiz'),
    side: { label: 'More goals', href: '/quiz', consult: false },
  }
}

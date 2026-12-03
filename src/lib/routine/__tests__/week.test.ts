import { normaliseDay } from '..'
import { dayOn, hoursWords, listWords, nightLength, normaliseWeek, timesOn, varies, weekNotes } from '../week'
import { WEEK_COPY } from '../week-copy'
import { guideWithDay } from '@/lib/guide/day'
import { buildGuide, normaliseGuideSeed } from '@/lib/guide/build'
import { guideCalendar } from '@/lib/guide/calendar'
import { todayFrom } from '@/lib/hub/home'
import { MOCK_CATALOGUE } from '@/lib/catalogue/mock-catalogue'

/** Their times through the week: the same, weekends different, or day by day. */

const H = 60
const usual = { wake: 7 * H, bed: 23 * H }
const weekdays = { wake: 6 * H, bed: 23 * H }
const weekend = { wake: 9 * H, bed: 1 * H }
const sevenOf = (wd: typeof usual, we: typeof usual) => [wd, wd, wd, wd, wd, we, we]

describe('the week, made whole', () => {
  it('is nothing to store when it’s the same every day, or nonsense', () => {
    expect(normaliseWeek('same', sevenOf(weekdays, weekend), usual)).toEqual({ pattern: 'same', week: null })
    expect(normaliseWeek('weekend', [weekdays], usual)).toEqual({ pattern: 'same', week: null })
    expect(normaliseWeek('fortnightly', sevenOf(weekdays, weekend), usual)).toEqual({ pattern: 'same', week: null })
  })

  it('keeps weekdays alike and the weekend alike for "weekends are different"', () => {
    const odd = [weekdays, { wake: 0, bed: 0 }, weekdays, weekdays, weekdays, weekend, { wake: 10 * H, bed: 2 * H }]
    const { pattern, week } = normaliseWeek('weekend', odd, usual)
    expect(pattern).toBe('weekend')
    expect(week).toEqual(sevenOf(weekdays, weekend))
  })

  it('keeps all seven day by day, filling gaps from their usual times', () => {
    const raw = [weekdays, { wake: 'x' }, weekdays, weekdays, weekdays, weekend, weekend]
    const { week } = normaliseWeek('each', raw, usual)
    expect(week![1]).toEqual({ wake: usual.wake, bed: usual.bed })
    expect(week![5]).toEqual(weekend)
  })

  it('leads the saved day with Monday, and leaves a same-every-day day as it always was', () => {
    const day = normaliseDay({ wake: 8 * H, bed: 22 * H, pattern: 'weekend', week: sevenOf(weekdays, weekend), assumed: false })
    expect(day).toMatchObject({ wake: weekdays.wake, bed: weekdays.bed, pattern: 'weekend' })
    expect(day.week).toHaveLength(7)
    const plain = normaliseDay({ wake: 8 * H, bed: 22 * H, pattern: 'same', week: sevenOf(weekdays, weekend) })
    expect('pattern' in plain || 'week' in plain).toBe(false)
  })
})

describe('a day of the week', () => {
  const day = normaliseDay({ ...weekdays, pattern: 'weekend', week: sevenOf(weekdays, weekend), trainAt: 18 * H, assumed: false })

  it('reads each day’s own times, and Monday’s for a week that doesn’t vary', () => {
    expect(timesOn(day, 0)).toEqual(weekdays)
    expect(timesOn(day, 6)).toEqual(weekend)
    expect(timesOn(day, 7)).toEqual(weekdays)
    expect(dayOn(day, 5)).toMatchObject({ wake: 9 * H, bed: 1 * H, trainAt: 18 * H })
    expect(varies(day)).toBe(true)
    expect(varies(normaliseDay(usual))).toBe(false)
  })

  it('measures a night from going to bed to getting up the next morning, past midnight included', () => {
    expect(nightLength(normaliseDay(usual), 0)).toBe(8 * H)
    expect(nightLength(day, 4)).toBe(10 * H) // Friday: bed 11pm, up 9am Saturday
    expect(nightLength(day, 5)).toBe(8 * H) // Saturday: bed 1am, up 9am Sunday
    expect(nightLength(day, 6)).toBe(5 * H) // Sunday: bed 1am, up 6am Monday
  })
})

describe('the notes under the times', () => {
  it('says nothing about a regular eight hours', () => {
    expect(weekNotes(normaliseDay(usual))).toEqual([])
  })

  it('says when every night is short', () => {
    const notes = weekNotes(normaliseDay({ wake: 6 * H, bed: 23 * H + 30 }))
    expect(notes).toEqual([{ kind: 'short-night', text: WEEK_COPY.shortEveryNight('6½ hours') }])
  })

  it('names the short nights, and a week that swings a long way', () => {
    const day = normaliseDay({ ...weekdays, pattern: 'weekend', week: sevenOf(weekdays, weekend) })
    const notes = weekNotes(day)
    expect(notes.map((n) => n.kind)).toEqual(['short-night', 'big-swing'])
    expect(notes[0].text).toBe(WEEK_COPY.shortSomeNights('Sunday', 1, '5 hours', false))
    expect(notes[1].text).toBe(WEEK_COPY.bigSwing('3 hours'))
  })

  it('words hours and lists plainly', () => {
    expect([hoursWords(60), hoursWords(360), hoursWords(390), hoursWords(375)]).toEqual(['1 hour', '6 hours', '6½ hours', '6 hours 15 minutes'])
    expect([listWords(['Sunday']), listWords(['Friday', 'Saturday']), listWords(['A', 'B', 'C'])]).toEqual(['Sunday', 'Friday and Saturday', 'A, B and C'])
  })

  it('never names a product or what one does', () => {
    const all = [WEEK_COPY.shortEveryNight('6 hours'), WEEK_COPY.shortSomeNights('Sunday', 1, '5 hours', false), WEEK_COPY.bigSwing('3 hours')].join(' ')
    expect(all).not.toMatch(/CHRGD|magnesium|supplement|product|helps|improve/i)
  })
})

describe('a guide on a week that varies', () => {
  const products = MOCK_CATALOGUE.filter((p) => p.variants.some((v) => v.available)).slice(0, 4)
  const base = buildGuide({
    token: 'g_week_test',
    now: '2026-11-24T10:00:00.000Z',
    plan: 'subscription',
    lines: products.map((p) => ({ productId: p.id })),
    seed: normaliseGuideSeed({ firstName: 'Sam', goals: ['muscle'] }),
    catalogue: MOCK_CATALOGUE,
  })
  const guide = guideWithDay(base, { ...weekdays, pattern: 'weekend', week: sevenOf(weekdays, weekend), trainAt: 18 * H, trainWeekdays: [0, 2, 4] }, MOCK_CATALOGUE)
  const fromWake = guide.routine.items.find((i) => i.anchor === 'morning' && i.minutes !== null)

  it('saves the week through "Set your day"', () => {
    expect(fromWake).toBeDefined()
    expect(guide.routine.day).toMatchObject({ pattern: 'weekend', wake: weekdays.wake })
    expect(guide.routine.day.week?.[5]).toEqual(weekend)
  })

  it('moves Saturday’s times on the Today card, and leaves Monday’s', () => {
    if (!fromWake) throw new Error('no product timed from waking')
    const saturday = todayFrom(guide, new Date('2026-11-28T10:00:00Z'), [])
    const monday = todayFrom(guide, new Date('2026-11-30T10:00:00Z'), [])
    expect(saturday.find((i) => i.productId === fromWake.productId)!.minutes).toBe(9 * H + 30)
    expect(monday.find((i) => i.productId === fromWake.productId)!.minutes).toBe(6 * H + 30)
  })

  it('splits a reminder across the days it lands at each time', () => {
    if (!fromWake) throw new Error('no product timed from waking')
    const ics = guideCalendar(guide, new Date('2026-11-24T10:00:00Z'))
    expect(ics).toContain('RRULE:FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR')
    expect(ics).toContain('RRULE:FREQ=WEEKLY;BYDAY=SA,SU')
    expect(ics).toContain('T063000')
    expect(ics).toContain('T093000')
    expect(ics).not.toContain('RRULE:FREQ=DAILY')
  })
})

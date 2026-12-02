/**
 * @jest-environment node
 */
import { BUCKET_COUNT } from '../assignment'
import { DEFAULT_EMAIL_GATE, emailGateGroup, normaliseEmailGate, parseEmailGateGroup, shuffledBucket } from '../email-gate'
import { funnelsFrom } from '@/lib/stack-emails/store'
import { patchFromEvent } from '@/lib/analytics/sessions'
import { cleanEmail } from '@/lib/stack-emails/client'
import { stackCopyEmail } from '@/lib/stack-emails/email'

const ON = { on: true, share: 25 }
const buckets = Array.from({ length: BUCKET_COUNT }, (_, i) => i)

describe('who is asked for their email', () => {
  it('is nobody while the test is off, pinned or not', () => {
    expect(DEFAULT_EMAIL_GATE.on).toBe(false)
    expect(emailGateGroup(3, DEFAULT_EMAIL_GATE)).toBeNull()
    expect(emailGateGroup(3, DEFAULT_EMAIL_GATE, 'asked')).toBeNull()
  })

  it('asks exactly the share set, out of every bucket', () => {
    expect(buckets.filter((b) => emailGateGroup(b, ON) === 'asked')).toHaveLength(25)
    expect(buckets.filter((b) => emailGateGroup(b, { on: true, share: 50 }) === 'asked')).toHaveLength(50)
  })

  it('doesn’t line up with the quiz test’s low buckets or the consult’s high ones', () => {
    // A 25% quiz split is buckets 0–24; the consult's reads from 99 down.
    const asked = buckets.filter((b) => emailGateGroup(b, ON) === 'asked')
    const lowOverlap = asked.filter((b) => b < 25).length
    const highOverlap = asked.filter((b) => b >= 75).length
    expect(lowOverlap).toBeGreaterThan(2)
    expect(lowOverlap).toBeLessThan(12)
    expect(highOverlap).toBeGreaterThan(2)
    expect(highOverlap).toBeLessThan(12)
    // Every bucket lands somewhere different.
    expect(new Set(buckets.map(shuffledBucket)).size).toBe(BUCKET_COUNT)
  })

  it('keeps a visitor in their group, and lets a pin choose one for QA', () => {
    expect(emailGateGroup(42, ON)).toBe(emailGateGroup(42, ON))
    expect(emailGateGroup(42, ON, 'asked')).toBe('asked')
    expect(emailGateGroup(42, ON, 'open')).toBe('open')
    expect(emailGateGroup(null, ON)).toBe('open')
  })

  it('reads settings and pins safely', () => {
    expect(normaliseEmailGate({ on: 'yes', share: 250 })).toEqual({ on: false, share: 100 })
    expect(normaliseEmailGate(null)).toEqual(DEFAULT_EMAIL_GATE)
    expect(parseEmailGateGroup('asked')).toBe('asked')
    expect(parseEmailGateGroup('nope')).toBeNull()
  })
})

describe('the comparison', () => {
  const row = (over: Partial<Parameters<typeof funnelsFrom>[0][number]> = {}) => ({ email_gate: 'open', email_at: null, results_at: null, checkout_at: null, purchase_at: null, purchase_pence: null, ...over })

  it('counts each group’s funnel from its visits', () => {
    const t = '2026-12-01T10:00:00Z'
    const g = funnelsFrom([
      row({ email_gate: 'asked', email_at: t, results_at: t, checkout_at: t, purchase_at: t, purchase_pence: 4999 }),
      row({ email_gate: 'asked' }),
      row({ email_gate: 'open', results_at: t }),
      row({ email_gate: 'open', results_at: t, checkout_at: t }),
      row({ email_gate: null }),
    ])
    expect(g.asked).toMatchObject({ reached: 2, gaveEmail: 1, sawStack: 1, checkout: 1, ordered: 1, revenuePence: 4999 })
    expect(g.open).toMatchObject({ reached: 2, gaveEmail: 0, sawStack: 2, checkout: 1, ordered: 0 })
  })

  it('stamps a visit with its group, when it reached the gate, and when it gave an email', () => {
    const at = '2026-12-01T10:00:00Z'
    expect(patchFromEvent({ event: 'stack_gate', props: { group: 'asked' }, path: '/quiz', at })).toMatchObject({ email_gate: 'asked', gate_at: at })
    expect(patchFromEvent({ event: 'stack_gate', props: { group: 'sideways' }, path: '/quiz', at })).toMatchObject({ email_gate: null })
    expect(patchFromEvent({ event: 'stack_email', props: {}, path: '/quiz', at })).toMatchObject({ email_at: at })
  })
})

describe('the address and the copy', () => {
  it('takes an address loosely, lowercased', () => {
    expect(cleanEmail('  Jamie@Example.COM ')).toBe('jamie@example.com')
    expect(cleanEmail('nope')).toBeNull()
    expect(cleanEmail('a@b')).toBeNull()
  })

  it('sends product names only, escaped, and a way back', () => {
    const email = stackCopyEmail(['CHRGD Whey Protein', '<b>Bad</b>'], { stack: 'https://x.test/quiz#stack', base: 'https://x.test' })
    expect(email.subject).toBe('Your CHRGD stack')
    expect(email.text).toContain('- CHRGD Whey Protein')
    expect(email.text).toContain('https://x.test/quiz#stack')
    expect(email.html).not.toContain('<b>Bad</b>')
    expect(email.html).toContain('&lt;b&gt;Bad&lt;/b&gt;')
  })
})

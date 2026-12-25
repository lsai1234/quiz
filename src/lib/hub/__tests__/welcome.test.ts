import { arrivalFrom, needsSetup } from '../welcome'
import { WELCOME_COPY } from '../welcome-copy'

describe('the first time in the hub', () => {
  it('sets up a training week when it is theirs and there isn’t one', () => {
    expect(needsSetup({ open: true, training: { allowed: true, hasPlan: false } })).toBe(true)
  })

  it('has nothing to set up with a week built, training off or not theirs, or the hub closed', () => {
    expect(needsSetup({ open: true, training: { allowed: true, hasPlan: true } })).toBe(false)
    expect(needsSetup({ open: true, training: null })).toBe(false)
    expect(needsSetup({ open: true, training: { allowed: false, hasPlan: false } })).toBe(false)
    expect(needsSetup({ open: false, training: { allowed: true, hasPlan: false } })).toBe(false)
  })

  it('reads where they arrived from, and nothing else', () => {
    expect(arrivalFrom('joined')).toBe('joined')
    expect(arrivalFrom('arrived')).toBe('arrived')
    expect(arrivalFrom('<script>')).toBeNull()
    expect(arrivalFrom(null)).toBeNull()
  })

  it('makes no health claims, puts no one under pressure, and can wait', () => {
    const all = Object.values(WELCOME_COPY).join(' ')
    expect(all).not.toMatch(/\b(helps?|boosts?|improves?|supports?|burns?|heal|cure|treat|energy|sleep better)\b/i)
    expect(all).not.toMatch(/\b(hurry|now or never|last chance|don[’']t miss|limited time|only today)\b/i)
    expect(WELCOME_COPY.later).toBe('Do this later')
  })
})

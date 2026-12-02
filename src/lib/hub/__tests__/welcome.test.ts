import { arrivalFrom, welcomeSteps, type WelcomeInput } from '../welcome'
import { WELCOME_COPY } from '../welcome-copy'

const everything: WelcomeInput = { open: true, guide: true, training: { allowed: true, ready: false, hasPlan: false }, trainer: true }

describe('"Set up your hub": which steps a member sees', () => {
  it('walks a new member through everything their hub has', () => {
    expect(welcomeSteps(everything)).toEqual(['hello', 'day', 'ready', 'setup', 'trainer', 'done'])
  })

  it('skips what is already done: the readiness questions, then the plan', () => {
    expect(welcomeSteps({ ...everything, training: { allowed: true, ready: true, hasPlan: false } })).toEqual(['hello', 'day', 'setup', 'trainer', 'done'])
    expect(welcomeSteps({ ...everything, training: { allowed: true, ready: true, hasPlan: true } })).toEqual(['hello', 'day', 'trainer', 'done'])
  })

  it('leaves out what is switched off or not theirs', () => {
    expect(welcomeSteps({ ...everything, trainer: false, training: null })).toEqual(['hello', 'day', 'done'])
    expect(welcomeSteps({ ...everything, guide: false, trainer: false })).toEqual(['hello', 'ready', 'setup', 'done'])
    expect(welcomeSteps({ ...everything, training: { allowed: false, ready: false, hasPlan: false } })).toEqual(['hello', 'day', 'trainer', 'done'])
  })

  it('has no setup at all when there is nothing to set up, or the hub is closed', () => {
    expect(welcomeSteps({ open: true, guide: false, training: null, trainer: false })).toEqual([])
    expect(welcomeSteps({ ...everything, open: false })).toEqual([])
  })

  it('reads where they arrived from, and nothing else', () => {
    expect(arrivalFrom('joined')).toBe('joined')
    expect(arrivalFrom('arrived')).toBe('arrived')
    expect(arrivalFrom('<script>')).toBeNull()
    expect(arrivalFrom(null)).toBeNull()
  })
})

describe('"Set up your hub": the words', () => {
  const all = Object.values(WELCOME_COPY)
    .map((v) => (typeof v === 'function' ? (v as (...a: unknown[]) => string)('Sam', 3) : v))
    .join(' ')

  it('makes no health claims and puts no one under pressure', () => {
    expect(all).not.toMatch(/\b(helps?|boosts?|improves?|supports?|burns?|heal|cure|treat|energy|sleep better)\b/i)
    expect(all).not.toMatch(/\b(hurry|now or never|last chance|don[’']t miss|limited time|only today)\b/i)
  })

  it('lets every step wait', () => {
    expect(WELCOME_COPY.later).toBe('Do this later')
    expect(WELCOME_COPY.readyWaitLine).toMatch(/Nothing is saved/)
  })
})

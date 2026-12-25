/** Signing in with an emailed code: what it proves, how long it lasts, and what it leaves behind. */
const mockSent: { email: string; code: string }[] = []
jest.mock('@/lib/notify/account', () => ({
  sendSignInCode: jest.fn(async (input: { email: string; code: string }) => {
    mockSent.push(input)
    return true
  }),
}))

import { requestSignInCode, signInWithCode } from '@/lib/auth/code'
import { hashPassword, verifyPassword } from '@/lib/auth/password'
import { createSession, getUserForSession } from '@/lib/db/sessions'
import { createUser, getUserByEmail } from '@/lib/db/users'
import { emailProven, markEmailProven } from '@/lib/hub/email-proof'

const ENV = { ...process.env }
beforeEach(() => {
  mockSent.length = 0
  process.env.NOTIFY_SOURCE = 'mock'
})
afterEach(() => {
  process.env = { ...ENV }
})
const last = () => mockSent[mockSent.length - 1].code
const wrong = (code: string) => (code === '000000' ? '111111' : '000000')

it('makes the account of someone who bought as a guest, with their address proven', async () => {
  expect(await requestSignInCode('Guest@Example.com')).toBe('sent')
  expect(await getUserByEmail('guest@example.com')).toBeNull()
  const r = await signInWithCode('guest@example.com ', last())
  expect(r.ok && r.user.email).toBe('guest@example.com')
  expect(r.ok && (await emailProven(r.user))).toBe(true)
  expect(r.ok && r.user.passwordHash).toBeNull()
})

it('works once', async () => {
  await requestSignInCode('once@example.com')
  const code = last()
  expect((await signInWithCode('once@example.com', code)).ok).toBe(true)
  expect(await signInWithCode('once@example.com', code)).toEqual({ ok: false, reason: 'expired' })
})

it('is refused for another address, after 15 minutes, and after five tries', async () => {
  const now = Date.now()
  await requestSignInCode('a@example.com', now)
  const a = last()
  await requestSignInCode('b@example.com', now)
  if (a !== last()) expect((await signInWithCode('b@example.com', a, {}, now)).ok).toBe(false)
  expect(await signInWithCode('a@example.com', a, {}, now + 16 * 60_000)).toEqual({ ok: false, reason: 'expired' })

  await requestSignInCode('tries@example.com', now)
  const code = last()
  for (let i = 0; i < 4; i++) expect(await signInWithCode('tries@example.com', wrong(code), {}, now)).toEqual({ ok: false, reason: 'wrong' })
  expect(await signInWithCode('tries@example.com', wrong(code), {}, now)).toEqual({ ok: false, reason: 'tries' })
  expect(await signInWithCode('tries@example.com', code, {}, now)).toEqual({ ok: false, reason: 'tries' })
})

it('sends five an hour to one address at most', async () => {
  const now = Date.now()
  for (let i = 0; i < 5; i++) expect(await requestSignInCode('often@example.com', now + i)).toBe('sent')
  expect(await requestSignInCode('often@example.com', now + 6)).toBe('throttled')
  expect(await requestSignInCode('often@example.com', now + 61 * 60_000)).toBe('sent')
})

it('takes an account back from whoever made it on an address that isn’t theirs', async () => {
  const squatter = await createUser({ email: 'mine@example.com', passwordHash: hashPassword('squatters-password') })
  const { token } = await createSession(squatter.id)
  await requestSignInCode('mine@example.com')
  const r = await signInWithCode('mine@example.com', last())
  expect(r.ok && r.user.id).toBe(squatter.id)
  expect(r.ok && r.user.passwordHash).toBeNull()
  expect(await getUserForSession(token)).toBeNull()
})

it('leaves a member’s password alone once their address is proven', async () => {
  const user = await createUser({ email: 'member@example.com', passwordHash: hashPassword('my-own-password') })
  await markEmailProven(user)
  await requestSignInCode('member@example.com')
  const r = await signInWithCode('member@example.com', last())
  expect(r.ok && verifyPassword('my-own-password', r.user.passwordHash)).toBe(true)
})

it('says so when no email can be sent at all', async () => {
  process.env.NOTIFY_SOURCE = 'manual'
  expect(await requestSignInCode('x@example.com')).toBe('unavailable')
})

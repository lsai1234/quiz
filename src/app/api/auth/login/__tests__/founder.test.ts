/**
 * @jest-environment node
 */
const started: string[] = []
jest.mock('@/lib/auth/session', () => ({ startHubSession: async (id: string) => void started.push(id) }))

import { POST as login } from '../route'
import { POST as signup } from '../../signup/route'
import { createUser, getUserByEmail } from '@/lib/db/users'
import { hashPassword } from '@/lib/auth/password'
import { hubAccess, isOpen } from '@/lib/hub/access'
import { deleteAccount } from '@/lib/db/erasure'
import { __resetRateLimit } from '@/lib/portal/rate-limit'

const env = { ...process.env }
const call = (handler: typeof login, body: unknown) =>
  handler(new Request('http://x/api/auth', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '10.0.0.1' }, body: JSON.stringify(body) }))

describe('a founder login on the member hub', () => {
  beforeEach(() => {
    process.env.FOUNDER_1_EMAIL = 'One@Example.com'
    process.env.FOUNDER_1_PASSWORD = 'founder-password-1'
    process.env.FOUNDER_1_NAME = 'First Founder'
    process.env.FOUNDER_2_EMAIL = 'two@example.com'
    process.env.FOUNDER_2_PASSWORD = 'founder-password-2'
    started.length = 0
    __resetRateLimit()
  })
  afterAll(() => {
    process.env = env
  })

  it('makes their member account the first time, and opens the hub with no order', async () => {
    const res = await call(login, { email: 'one@example.com', password: 'founder-password-1' })
    expect(res.status).toBe(200)
    const user = (await getUserByEmail('one@example.com'))!
    expect(user).toMatchObject({ name: 'First Founder', passwordHash: null })
    expect(started).toEqual([user.id])
    const access = await hubAccess(user)
    expect(access).toMatchObject({ state: 'subscriber', plan: null, hubPlan: null, until: null, founder: true })
    expect(isOpen(access)).toBe(true)

    // The same account next time.
    await call(login, { email: 'ONE@example.com', password: 'founder-password-1' })
    expect(started).toEqual([user.id, user.id])
  })

  it('keeps an account they already had, with its own password still working', async () => {
    const had = await createUser({ email: 'two@example.com', name: 'Second', passwordHash: hashPassword('my-member-password') })
    // Their address on its own opens nothing: only the founder password does.
    expect((await call(login, { email: 'two@example.com', password: 'my-member-password' })).status).toBe(200)
    expect(isOpen(await hubAccess(had))).toBe(false)
    expect((await call(login, { email: 'two@example.com', password: 'founder-password-2' })).status).toBe(200)
    expect(started).toEqual([had.id, had.id])
    expect(isOpen(await hubAccess(had))).toBe(true)
  })

  it('closes when the founder is taken off the list, or deletes the account', async () => {
    await call(login, { email: 'one@example.com', password: 'founder-password-1' })
    const user = (await getUserByEmail('one@example.com'))!
    delete process.env.FOUNDER_1_EMAIL
    expect(isOpen(await hubAccess(user))).toBe(false)
    process.env.FOUNDER_1_EMAIL = 'one@example.com'
    expect(isOpen(await hubAccess(user))).toBe(true)
    await deleteAccount(user.id)
    expect(isOpen(await hubAccess(user))).toBe(false)
  })

  it('refuses a wrong password, then locks after too many', async () => {
    for (let n = 0; n < 8; n++) {
      const res = await call(login, { email: 'one@example.com', password: `wrong-${n}` })
      expect(res.status).toBe(401)
      expect((await res.json()).error).toBe('Incorrect email or password')
    }
    const locked = await call(login, { email: 'one@example.com', password: 'founder-password-1' })
    expect(locked.status).toBe(429)
    expect(started).toEqual([])
  })

  it('won’t let anyone sign up with a founder’s address', async () => {
    process.env.FOUNDER_3_EMAIL = 'three@example.com'
    process.env.FOUNDER_3_PASSWORD = 'founder-password-3'
    const res = await call(signup, { email: 'three@example.com', password: 'somebody-else-1' })
    expect(res.status).toBe(409)
    expect(await getUserByEmail('three@example.com')).toBeNull()
  })

  it('leaves a member’s own sign-in as it was', async () => {
    const member = await createUser({ email: 'member@example.com', passwordHash: hashPassword('member-password-1') })
    expect((await call(login, { email: 'member@example.com', password: 'founder-password-1' })).status).toBe(401)
    expect((await call(login, { email: 'member@example.com', password: 'member-password-1' })).status).toBe(200)
    expect(started).toEqual([member.id])
    expect(isOpen(await hubAccess(member))).toBe(false)
  })
})

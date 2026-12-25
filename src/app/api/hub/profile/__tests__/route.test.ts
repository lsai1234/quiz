/**
 * @jest-environment node
 */
const mockUser: { current: unknown } = { current: null }
jest.mock('@/lib/auth/session', () => ({ getHubUser: async () => mockUser.current }))

import { POST } from '../route'
import { createUser, getUserById } from '@/lib/db/users'

const post = (body: unknown) => POST(new Request('http://x/api/hub/profile', { method: 'POST', body: JSON.stringify(body) }))

it('needs a signed-in member and a name', async () => {
  mockUser.current = null
  expect((await post({ name: 'Linda' })).status).toBe(401)
  mockUser.current = await createUser({ email: 'profile-none@example.com' })
  for (const bad of [{ name: '   ' }, { name: 7 }, {}, null]) expect((await post(bad)).status).toBe(400)
})

it('keeps what they’d like to be called, tidied', async () => {
  const user = await createUser({ email: 'profile@example.com' })
  mockUser.current = user
  expect(await (await post({ name: '  linda   may ' })).json()).toEqual({ name: 'Linda may' })
  expect((await getUserById(user.id))?.name).toBe('Linda may')
})

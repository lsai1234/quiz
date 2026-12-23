/**
 * @jest-environment node
 */
const mockUser: { current: unknown } = { current: null }
jest.mock('@/lib/auth/session', () => ({ getHubUser: async () => mockUser.current }))
const sent = jest.fn()
jest.mock('../send', () => ({ sendToDevices: async (m: unknown) => sent(m) }))
import { POST as trainerPost } from '@/app/api/hub/trainer/route'
import { POST as trainingPost } from '@/app/api/hub/training/route'
import { MOCK_CATALOGUE } from '@/lib/catalogue'
import { createUser } from '@/lib/db/users'
import { saveServiceSettings, saveTrainerProfile } from '@/lib/offer/store'
import { createOrderFromCheckout } from '@/lib/orders/service'
import { markPlanChecked } from '@/lib/training/store'
import { setPushPrefs } from '../prefs'
import { trainerAlert } from '../trainer-alert'

const post = (route: (r: Request) => Promise<Response>, body: unknown) =>
  route(new Request('http://x', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }))
const prefs = { days: [0, 2, 4], minutes: 45, focus: 'muscle', split: 'auto', equipment: 'gym', experience: 'some', avoid: [], activities: [], trainAt: null }

beforeEach(async () => {
  sent.mockReset()
  await setPushPrefs({ trainer: true })
})

it('never puts the member or their words on the lock screen, and opens their thread', () => {
  const m = trainerAlert('comment', 'user 1', 72)
  expect(m.url).toBe('/founderhub/trainer?member=user%201')
  expect(m.body).toMatch(/72 hours/)
})

it('tells the founders about a plan to check once, and about each comment, unless switched off', async () => {
  await saveServiceSettings({ training: true, trainer: true })
  await saveTrainerProfile({ name: 'Jack', replyHours: 72, checksPlans: true })
  const user = await createUser({ email: `alert-${Date.now()}@example.com`, name: 'Private Name' })
  mockUser.current = user
  await createOrderFromCheckout({ channel: 'quiz', email: user.email, userId: user.id, status: 'paid', lines: [{ sku: null, productId: MOCK_CATALOGUE[0].id, title: 'x', quantity: 1, unitPrice: 20 }] } as never)
  sent.mockReset()

  await post(trainingPost, { action: 'ready' })
  expect((await post(trainingPost, { action: 'build', prefs })).status).toBe(200)
  expect(sent).toHaveBeenCalledTimes(1)
  expect(sent.mock.calls[0][0]).toMatchObject({ title: 'Training plan to check' })

  // Already waiting: a rebuild doesn't buzz again. Checked, then rebuilt: it does.
  await post(trainingPost, { action: 'build', prefs })
  expect(sent).toHaveBeenCalledTimes(1)
  await markPlanChecked(user.id, 'Jack')
  await post(trainingPost, { action: 'build', prefs })
  expect(sent).toHaveBeenCalledTimes(2)

  const comment = { action: 'feedback', target: { kind: 'plan' }, reasons: ['too-long'], comment: 'My private words' }
  expect((await post(trainerPost, comment)).status).toBe(200)
  expect(sent).toHaveBeenCalledTimes(3)
  expect(sent.mock.calls[2][0]).toMatchObject({ title: 'New comment for the trainer' })
  expect(JSON.stringify(sent.mock.calls)).not.toMatch(/Private Name|My private words|@example\.com/)

  await setPushPrefs({ trainer: false })
  await post(trainerPost, comment)
  expect(sent).toHaveBeenCalledTimes(3)
})

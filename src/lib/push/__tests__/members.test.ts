/**
 * @jest-environment node
 */
import { MOCK_CATALOGUE } from '@/lib/catalogue'
import { createUser } from '@/lib/db/users'
import { getEngine } from '@/lib/db/engine'
import { saveServiceSettings, saveTrainerProfile } from '@/lib/offer/store'
import { createOrderFromCheckout } from '@/lib/orders/service'
import { markEmailProven } from '@/lib/hub/email-proof'
import { newPlan } from '@/lib/training/edit'
import { getTraining, saveTraining } from '@/lib/training/store'
import type { TrainingPrefs } from '@/lib/training/types'
import { addMemberDevice, getMemberPush, memberSubscription, removeMemberDevice, sendTakeReminders, sendToMember, sendTrainingReminders, setReminderChoices, tellMemberOfReply } from '../members'
import { listDevices } from '../devices'
import { ensureVapidKeys } from '../keys'
import { sendToDevices } from '../send'

const sendNotification = jest.fn()
jest.mock('web-push', () => {
  const actual = jest.requireActual('web-push')
  return { __esModule: true, default: { generateVAPIDKeys: actual.generateVAPIDKeys, sendNotification: (...a: unknown[]) => sendNotification(...a) } }
})

const sub = (n: number, host = 'web.push.apple.com') => ({ endpoint: `https://${host}/Q${n}`, keys: { p256dh: 'BOr1Z3l5d3Rr2u8W', auth: 'k8JV6sjdbhAi' } })
const prefs: TrainingPrefs = { days: [0, 2, 4], minutes: 45, focus: 'muscle', split: 'auto', equipment: 'gym', experience: 'some', avoid: [], activities: [], trainAt: 18 * 60 }
const MONDAY = (() => {
  const d = new Date()
  d.setUTCDate(d.getUTCDate() + ((8 - d.getUTCDay()) % 7))
  d.setUTCHours(7, 30, 0, 0)
  return d
})()
const plus = (days: number) => new Date(MONDAY.getTime() + days * 86_400_000)
const last = () => JSON.parse(sendNotification.mock.calls.at(-1)![1] as string)

beforeEach(async () => {
  sendNotification.mockReset()
  sendNotification.mockResolvedValue({ statusCode: 201 })
  await (await getEngine()).run('DELETE FROM push_devices')
  await ensureVapidKeys()
})

describe('members’ phones', () => {
  it('takes only the browsers’ own push services', () => {
    expect(memberSubscription(sub(1))).not.toBeNull()
    expect(memberSubscription(sub(1, 'fcm.googleapis.com'))).not.toBeNull()
    expect(memberSubscription(sub(1, 'updates.push.services.mozilla.com'))).not.toBeNull()
    for (const host of ['evil.test', 'push.apple.com.evil.test', 'notpush.apple.com', '10.0.0.1', 'fcm.googleapis.com:8443', 'a@fcm.googleapis.com']) expect(memberSubscription(sub(1, host))).toBeNull()
  })

  it('has everything off to start, and off again when the last phone goes', async () => {
    expect((await getMemberPush('m-1')).choices).toEqual({ take: false, training: false, replies: false })
    const p = await addMemberDevice('m-1', sub(1))
    await addMemberDevice('m-1', sub(1))
    expect((await getMemberPush('m-1')).devices).toHaveLength(1)
    expect(p.choices.training).toBe(false)
    expect((await setReminderChoices('m-1', { training: true, replies: 'yes' })).choices).toEqual({ take: false, training: true, replies: false })
    expect((await removeMemberDevice('m-1', p.devices[0].id)).choices).toEqual({ take: false, training: false, replies: false })
  })

  it('never joins the founders’ list, and drops a phone that’s gone', async () => {
    await addMemberDevice('m-2', sub(2))
    expect(await listDevices()).toHaveLength(0)
    await sendToDevices({ title: 'New order', body: '', url: '/founderhub', tag: 'o' })
    expect(sendNotification).not.toHaveBeenCalled()
    sendNotification.mockRejectedValueOnce(Object.assign(new Error('gone'), { statusCode: 410 }))
    expect(await sendToMember('m-2', { title: 'x', body: '', url: '/myhub', tag: 't' })).toBe(0)
    expect((await getMemberPush('m-2')).devices).toHaveLength(0)
  })
})

describe('what goes', () => {
  async function member(email: string) {
    const user = await createUser({ email, name: 'Alex' })
    const [p] = MOCK_CATALOGUE
    await createOrderFromCheckout({ channel: 'shop', email, userId: user.id, status: 'paid', lines: [{ sku: null, productId: p.id, title: p.title, variantTitle: 'One', quantity: 1, unitPrice: 20 }] } as never)
    await saveTraining({ ...(await getTraining(user.id)), plan: newPlan(user.id, prefs, MONDAY) })
    return user.id
  }

  it('one on a training day, none on a rest day, none unless asked', async () => {
    await saveServiceSettings({ training: true })
    const id = await member('push-a@example.com')
    await addMemberDevice(id, sub(10))
    expect(await sendTrainingReminders(MONDAY)).toEqual({ sent: 0 })
    await setReminderChoices(id, { training: true })
    expect(await sendTrainingReminders(MONDAY)).toEqual({ sent: 1 })
    expect(last()).toMatchObject({ title: expect.stringMatching(/^Today: /), body: expect.stringContaining('6pm, about'), url: '/myhub/training' })
    expect(await sendTrainingReminders(MONDAY)).toEqual({ sent: 0 })
    expect(await sendTrainingReminders(plus(1))).toEqual({ sent: 0 })
    expect(await sendTrainingReminders(plus(2))).toEqual({ sent: 1 })
    // Done already: nothing to say.
    const record = await getTraining(id)
    await saveTraining({ ...record, plan: { ...record.plan!, sessions: record.plan!.sessions.map((s) => ({ ...s, done: true })) } })
    expect(await sendTrainingReminders(plus(4))).toEqual({ sent: 0 })
    await saveServiceSettings({ training: false })
  })

  it('what to take: today’s products with their times, once a day, only when asked', async () => {
    const email = 'push-take@example.com'
    const user = await createUser({ email, name: 'Alex' })
    await markEmailProven(user as never)
    await createOrderFromCheckout({
      channel: 'quiz',
      email,
      status: 'paid',
      lines: MOCK_CATALOGUE.slice(0, 2).map((p) => ({ sku: null, productId: p.id, title: p.title, quantity: 1, unitPrice: 20 })),
      guideSeed: { day: { wake: 420, bed: 1380, trainAt: 1080, trainDays: 7, trainWeekdays: [0, 1, 2, 3, 4, 5, 6], assumed: false }, goals: ['muscle'], firstName: 'alex', stackName: 'Alex’s box' },
    } as never)
    await addMemberDevice(user.id, sub(11))
    const now = new Date()
    expect(await sendTakeReminders(now)).toEqual({ sent: 0 })
    await setReminderChoices(user.id, { take: true })
    expect(await sendTakeReminders(now)).toEqual({ sent: 1 })
    expect(last()).toMatchObject({ title: expect.stringMatching(/^Today: \d products? to take$/), url: '/myhub' })
    expect(await sendTakeReminders(now)).toEqual({ sent: 0 })
    expect(await sendTakeReminders(new Date(now.getTime() + 86_400_000))).toEqual({ sent: 1 })
  })

  it('a reply says there is one, and nothing about it', async () => {
    await saveTrainerProfile({ name: 'Jack' })
    await addMemberDevice('m-3', sub(3))
    await tellMemberOfReply('m-3')
    expect(sendNotification).not.toHaveBeenCalled()
    await setReminderChoices('m-3', { replies: true })
    await tellMemberOfReply('m-3')
    expect(last()).toEqual({ title: 'Jack has replied', body: 'Open your hub to read it.', url: '/myhub/trainer', tag: 'trainer-reply' })
  })
})

/**
 * @jest-environment node
 *
 * Signing up with someone else's address must never show their orders.
 */
import { createUser } from '@/lib/db/users'
import { createOrderFromCheckout } from '@/lib/orders/service'
import { listNotifications } from '@/lib/notify/outbox'
import { saveServiceSettings } from '@/lib/offer/store'
import { trainingAccess } from '@/lib/training/access'
import { hubAccess } from '../access'
import { emailProven, forgetEmailProof, ordersWho, proofUrl, proveWithKey } from '../email-proof'
import { finishLink, startLink } from '../link-order'

const account = async (email: string) => (await createUser({ email, password: 'a-long-password-1' } as never)) as { id: string; email: string; name: string }
const guestOrder = (email: string) =>
  createOrderFromCheckout({ channel: 'shop', email, status: 'paid', lines: [{ sku: null, productId: 'p', title: 'x', quantity: 1, unitPrice: 20 }] })

describe('an address nobody has proven', () => {
  it('shows none of the orders placed with it', async () => {
    await saveServiceSettings({ training: true })
    await guestOrder('victim@example.com')
    const stranger = await account('victim@example.com')
    expect(await emailProven(stranger)).toBe(false)
    expect(await ordersWho(stranger)).toEqual({ userId: stranger.id, email: null })
    expect((await hubAccess(stranger as never)).state).toBe('none')
    expect((await trainingAccess(stranger as never)).allowed).toBe(false)
    await saveServiceSettings({ training: false })
  })

  it('opens the hub once the code sent there comes back', async () => {
    await guestOrder('real@example.com')
    const user = await account('real@example.com')
    expect(await startLink(user, 'Real@Example.com')).toEqual({ sent: true })
    const sent = (await listNotifications({ limit: 50 })).find((n) => n.template === 'order-link-code' && n.email === 'real@example.com')!
    const code = sent.rendered.text.match(/\b(\d{6})\b/)![1]
    expect((await finishLink(user, code)).ok).toBe(true)
    expect(await emailProven(user)).toBe(true)
    expect((await hubAccess(user as never)).state).toBe('member')
  })

  it('stops after a few codes in an hour', async () => {
    const user = await account('many@example.com')
    for (let i = 0; i < 5; i++) expect((await startLink(user, user.email)).sent).toBe(true)
    expect((await startLink(user, user.email)).sent).toBe(false)
  })
})

describe('the link in our own emails', () => {
  const keyOf = (url: string) => new URL(url).searchParams.get('key')

  it('proves the address it was sent to, and no other', async () => {
    const url = await proofUrl('https://x.test', 'Receipt@example.com', false)
    expect(new URL(url).searchParams.get('new')).toBe('1')
    const other = await account('someone-else@example.com')
    expect(await proveWithKey(other, keyOf(url))).toBe(false)
    expect(await emailProven(other)).toBe(false)
    const user = await account('receipt@example.com')
    expect(await proveWithKey(user, 'made-up-key-that-is-long-enough')).toBe(false)
    expect(await proveWithKey(user, keyOf(url))).toBe(true)
    expect(await emailProven(user)).toBe(true)
    // A changed address starts again.
    expect(await emailProven({ ...user, email: 'moved@example.com' })).toBe(false)
    await forgetEmailProof(user.id)
    expect(await emailProven(user)).toBe(false)
  })

  it('runs out', async () => {
    const user = await account('late@example.com')
    const url = await proofUrl('https://x.test', user.email, true, Date.now() - 91 * 86_400_000)
    expect(await proveWithKey(user, keyOf(url))).toBe(false)
  })
})

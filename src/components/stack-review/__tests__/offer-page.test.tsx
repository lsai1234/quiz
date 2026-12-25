import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { StackReviewPage } from '../StackReviewPage'
import { MOCK_CATALOGUE } from '@/lib/catalogue'
import { invalidateCatalogue } from '@/lib/catalogue/load'
import { useQuizStore } from '@/lib/store'
import { buildStackBlueprint } from '@/lib/stack-blueprint/factory'
import { defaultAnswers } from '@/lib/quiz-answers'
import type { QuizAnswers } from '@/lib/types'
import { resetOfferSettings } from '@/hooks/useOfferSettings'
import { resetPricingOverrides, setPricingOverrides } from '@/lib/stack-blueprint/pricing'
import { publicOffer } from '@/lib/offer/public'
import { DEFAULT_OFFER, type OfferSettings } from '@/lib/offer/settings'
import { allOn } from '@/lib/offer/__tests__/fixtures'

jest.mock('@/lib/analytics/events', () => ({ track: jest.fn(), getSessionId: () => 's_test' }))

/**
 * The results page's offer: the products that are on, each with one reason, its
 * flavour, how long it lasts, its price and a switch; the rest behind "Add
 * something else"; once or monthly, or a line saying why not; one button that
 * pays; everything else folded. The free gift is never said without its
 * conditions, and switching it on or off moves no price.
 */

const answers = {
  ...defaultAnswers,
  name: 'Alex',
  track: 'performance',
  goals: ['muscle'],
  trainingFrequency: '3-4x',
  budget: '50-80',
  diet: 'mostly-good',
  caffeineLevel: 'medium',
  stimPreference: 'yes',
} as QuizAnswers

let offer: OfferSettings = DEFAULT_OFFER
let code: { discountPct: number } | null = null

function respond(body: unknown) {
  return Promise.resolve({ ok: true, json: async () => body })
}

beforeEach(() => {
  invalidateCatalogue()
  resetOfferSettings()
  code = null
  global.fetch = jest.fn().mockImplementation((url: string, init?: RequestInit) => {
    const u = String(url)
    if (u.includes('/api/offer')) return respond({ offer })
    if (u.includes('/api/checkout-promo')) return respond({ promo: null })
    if (u.includes('/api/competition')) return respond({ state: 'off' })
    if (u.includes('/api/partner-code')) {
      const typed = String(JSON.parse(String(init?.body ?? '{}')).code ?? '').toUpperCase()
      return respond(code ? { ok: true, code: typed, partnerName: null, ...code } : { ok: false, reason: 'Nope' })
    }
    return respond({ products: MOCK_CATALOGUE, source: 'mock' })
  }) as unknown as typeof fetch
  act(() => {
    useQuizStore.setState({ answers, stackBlueprint: buildStackBlueprint(answers, MOCK_CATALOGUE), stackLevel: 'performance', planType: 'oneoff' })
  })
})

afterEach(() => {
  act(() => useQuizStore.setState({ answers: defaultAnswers, stackBlueprint: null }))
  document.cookie = 'partner_ref=; path=/; max-age=0'
})

const shown = (o: OfferSettings) => publicOffer(o, MOCK_CATALOGUE, { bonusShown: true })
// Every depth over the minimum, so the bonus is on whichever one is chosen.
const everything = () => shown(allOn({ minSubtotal: 1 }))

const giftNote = () => waitFor(() => {
  const el = document.querySelector<HTMLElement>('[data-gift]')
  expect(el).not.toBeNull()
  return el!
})
const theBox = () => document.querySelector<HTMLElement>('[data-box]')!
const stickyBar = () => document.querySelector<HTMLElement>('div.fixed.inset-x-0.bottom-0')!
const cta = () => theBox().querySelector<HTMLElement>('[data-box-cta]')!
const rows = (on?: boolean) => [...theBox().querySelectorAll<HTMLElement>(`[data-box-row]${on === undefined ? '' : `[data-on="${on}"]`}`)]
const pounds = (text: string) => Number(/£([\d,]+\.\d\d)/.exec(text)?.[1].replace(',', ''))
const priceOf = (row: HTMLElement) => pounds(row.querySelector('[data-box-price]')!.textContent!)
const addMore = () => userEvent.click(theBox().querySelector<HTMLElement>('[data-add-more]')!)
const open = async (id: string) => {
  const fold = document.querySelector<HTMLElement>(`[data-fold="${id}"]`)!
  await userEvent.click(within(fold).getAllByRole('button')[0])
  return fold
}
/** Everything there is, switched on. */
async function fillTheBox() {
  await addMore()
  for (let i = 0; i < 30; i++) {
    const off = rows(false)[0]
    if (!off) break
    await userEvent.click(within(off).getByRole('switch'))
  }
}
const allOff = async () => {
  for (const r of rows(true)) await userEvent.click(within(r).getByRole('switch'))
}
const ready = () => screen.findByRole('region', { name: 'Your box' })

it('opens on what is on: one reason, how long it lasts, a price and a switch each, and one button', async () => {
  offer = everything()
  render(<StackReviewPage reducedMotion />)
  await ready()
  expect(screen.queryByRole('button', { name: /^(Essentials|Standard|Balanced|Complete)\b/ })).not.toBeInTheDocument()

  // Only what's on is listed; the rest are one tap away.
  expect(rows().length).toBeGreaterThan(0)
  expect(rows(false)).toHaveLength(0)
  for (const row of rows()) {
    expect(row.querySelector('[data-box-reason]')).toHaveTextContent(/\S/)
    expect(row.textContent).toMatch(/About .+ · £/)
  }
  // The box nobody chose is modest: £50 (£60 for a pair, or where one more product earns the saving), never empty.
  const list = rows().reduce((sum, r) => sum + priceOf(r), 0)
  expect(rows().length === 1 || list <= 60.005).toBe(true)

  // One button that pays; the dark bar shows the same price and never pays.
  expect(cta()).toHaveTextContent(/^Get my box · £/)
  expect(document.querySelectorAll('[data-box-cta]')).toHaveLength(1)
  await waitFor(() => expect(stickyBar()).toHaveTextContent('Your box · one-off'))
  expect(stickyBar()).toHaveTextContent('Continue →')
  expect(pounds(stickyBar().textContent!)).toBe(pounds(cta().textContent!))
})

it('takes the dark bar’s Continue to the plan, and orders nothing', async () => {
  offer = everything()
  render(<StackReviewPage reducedMotion />)
  await ready()
  const plan = document.getElementById('scene-plan')!
  plan.scrollIntoView = jest.fn()
  await userEvent.click(await screen.findByRole('button', { name: /^Continue/ }))
  expect(plan.scrollIntoView).toHaveBeenCalled()
  expect(plan).toHaveFocus()
  expect((global.fetch as jest.Mock).mock.calls.some(([u]) => /checkout$|\/api\/cart/.test(String(u)))).toBe(false)
})

it('switches a product off, keeps it in reach, and back on: every price follows at once', async () => {
  offer = everything()
  render(<StackReviewPage reducedMotion />)
  await ready()
  const before = cta().textContent!
  const count = rows(true).length
  const row = rows(true)[count - 1]
  const toggle = within(row).getByRole('switch')
  await userEvent.click(toggle)
  expect(toggle).toHaveAttribute('aria-checked', 'false')
  expect(rows(true)).toHaveLength(count - 1)
  if (count > 1) expect(pounds(cta().textContent!)).toBeLessThan(pounds(before))
  await userEvent.click(toggle)
  expect(toggle).toHaveAttribute('aria-checked', 'true')
  expect(cta().textContent).toBe(before)
})

it('adds a product switched on, and leaves every other switch where it was', async () => {
  offer = everything()
  render(<StackReviewPage reducedMotion />)
  await ready()
  const before = rows(true).map((r) => r.dataset.boxRow!)
  await addMore()
  const extra = rows(false).pop()!
  const id = extra.dataset.boxRow!
  await userEvent.click(within(extra).getByRole('switch'))
  expect(rows(true).map((r) => r.dataset.boxRow)).toEqual(expect.arrayContaining([...before, id]))
  expect(rows(true)).toHaveLength(before.length + 1)
})

it('offers a flavour where there is one to choose, and the choice sticks', async () => {
  offer = everything()
  render(<StackReviewPage reducedMotion />)
  await ready()
  const picker = theBox().querySelector<HTMLSelectElement>('select[data-box-flavour]')!
  const options = [...picker.options]
  expect(options.length).toBeGreaterThan(1)
  // In stock first.
  const firstOut = options.findIndex((o) => o.disabled)
  if (firstOut >= 0) expect(options.slice(firstOut).every((o) => o.disabled)).toBe(true)
  await userEvent.selectOptions(picker, options[1].value)
  expect(picker.value).toBe(options[1].value)
})

it('folds the rest away, and puts what is switched on onto their day', async () => {
  offer = everything()
  render(<StackReviewPage reducedMotion />)
  await ready()
  expect(screen.queryByRole('region', { name: 'Your day' })).not.toBeInTheDocument()
  expect([...document.querySelectorAll('[data-fold] h3')].map((h) => h.textContent)).toEqual([
    'What’s in each one', 'When to take them', 'How monthly works', 'Just want one?', 'Email me this box',
  ])
  await open('when')
  const day = screen.getByRole('region', { name: 'Your day' })
  // The Quick quiz has no sleep times: the stated day, said so.
  expect(day).toHaveTextContent('placed around a 7am start and an 11pm bedtime')
  for (const r of rows(true)) expect(day).toHaveTextContent(r.querySelector('[data-box-name]')!.textContent!)
})

it('keeps the box honest when everything is switched off: no order, and it says so', async () => {
  offer = everything()
  render(<StackReviewPage reducedMotion />)
  await ready()
  await allOff()
  expect(cta()).toBeDisabled()
  expect(within(theBox()).getByText('Switch on at least one product to make your box.')).toBeInTheDocument()
})

it('never shows a monthly option that can’t be chosen: it says why in one line', async () => {
  // The shipped £10 floor is under every product, so raise it to see the message.
  setPricingOverrides({ minSubscriptionMonthly: 25 })
  offer = everything()
  render(<StackReviewPage reducedMotion />)
  await ready()
  const cheapest = rows(true).reduce((a, r) => (priceOf(r) < priceOf(a) ? r : a)).dataset.boxRow
  for (const r of rows(true)) if (r.dataset.boxRow !== cheapest) await userEvent.click(within(r).getByRole('switch'))
  expect(within(theBox()).queryByRole('radio')).toBeNull()
  expect(theBox().querySelector('[data-no-monthly]')).toHaveTextContent(/^Monthly starts at £25\.00 a month, and this box comes to £\d+\.\d\d, so it’s a one-off\.$/)
  expect(document.querySelector('[data-fold="monthly"]')).toBeNull()
  resetPricingOverrides()
})

it('compares monthly with the same month bought as one-offs', async () => {
  offer = everything()
  act(() => useQuizStore.setState({ planType: 'subscription' }))
  render(<StackReviewPage reducedMotion />)
  await ready()
  await fillTheBox()
  expect(cta()).toHaveTextContent(/^Start monthly · £.* a month$/)
  const line = theBox().querySelector('[data-plan-line]')!.textContent!
  expect(line).toMatch(/^No minimum term\. The same month as one-offs would be £\d+\.\d\d\.$/)
  expect(pounds(line)).toBeGreaterThan(pounds(cta().textContent!))
})

it('never says "free" about the gift without its conditions and the terms beside it', async () => {
  offer = everything()
  render(<StackReviewPage reducedMotion />)
  const gift = await giftNote()
  expect(gift).toHaveTextContent(/First order only, one per customer\. Stacks from £1\.00 before any discount\. While stocks last\./)
  expect(within(gift).getByRole('link', { name: 'Free gift terms' })).toHaveAttribute('href', '/legal/free-gift')

  // Every other "free" on the page is about delivery or the member hub, and says so.
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  const loose: string[] = []
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const text = n.textContent ?? ''
    if (!/\bfree\b/i.test(text) || /free delivery/i.test(text)) continue
    if (n.parentElement?.closest('[data-bonus-note], [data-hub-card]')) continue
    loose.push(text)
  }
  expect(loose).toEqual([])
})

it('moves no price: the button is the same with the bonus on and off', async () => {
  offer = everything()
  const first = render(<StackReviewPage reducedMotion />)
  await giftNote()
  const withBonus = cta().textContent
  first.unmount()
  resetOfferSettings()
  offer = shown({ ...allOn({ minSubtotal: 1 }), bonus: { ...allOn().bonus, enabled: false } })
  render(<StackReviewPage reducedMotion />)
  await ready()
  expect(document.querySelector('[data-bonus-note]')).toBeNull()
  expect(cta().textContent).toBe(withBonus)
})

it('says nothing about a gift no box could reach', async () => {
  offer = shown(allOn({ minSubtotal: 1_000 }))
  render(<StackReviewPage reducedMotion />)
  await ready()
  expect(document.querySelector('[data-bonus-note]')).toBeNull()
})

async function typeCode(value: string) {
  await userEvent.click(screen.getByRole('button', { name: /got a discount code/i }))
  await userEvent.type(screen.getByPlaceholderText('Discount code'), value)
  await userEvent.click(screen.getByRole('button', { name: 'Apply' }))
}

it('keeps the gift and takes off a code worth less, saying why', async () => {
  offer = everything()
  code = { discountPct: 0.01 }
  render(<StackReviewPage reducedMotion />)
  await giftNote()
  await typeCode('SMALL1')
  expect(await screen.findByText(/^Not applied: the free .* is worth more on this order/)).toBeInTheDocument()
  expect(document.querySelector('[data-gift]')).not.toBeNull()
})

it('gives the code when it is worth more, and says so', async () => {
  offer = everything()
  code = { discountPct: 0.25 }
  render(<StackReviewPage reducedMotion />)
  await giftNote()
  // A bigger box, so a quarter off is worth more than the gift.
  await fillTheBox()
  await typeCode('BIG25')
  expect(await screen.findByText(/^Your code is worth more than the free .*, so you’ve got the code\.$/)).toBeInTheDocument()
  expect(document.querySelector('[data-gift]')).toBeNull()
})

it('sells one on its own from "Just want one?": the first product in the box', async () => {
  offer = DEFAULT_OFFER
  render(<StackReviewPage reducedMotion />)
  await ready()
  const fold = await open('one')
  const name = /^Start with the (.+)\. £\d+\.\d\d, delivered, one-off\.$/.exec(fold.querySelector('p')!.textContent!)![1]
  expect(rows()[0].querySelector('[data-box-name]')).toHaveTextContent(name)
  expect(within(fold).getByRole('button', { name: `Get the ${name}` })).toBeEnabled()
  expect(document.querySelector('[data-bonus-note]')).toBeNull()
})

it('emails the box once, and only says it went when it did', async () => {
  offer = everything()
  render(<StackReviewPage reducedMotion />)
  await ready()
  const fold = await open('email')
  const posts: Array<Record<string, unknown>> = []
  let sent = false
  const before = global.fetch
  global.fetch = jest.fn().mockImplementation((url: string, init?: RequestInit) => {
    if (!String(url).includes('/api/stack-email')) return before(url, init)
    posts.push(JSON.parse(String(init?.body)))
    return Promise.resolve({ ok: true, status: 200, json: async () => ({ ok: true, sent }) })
  }) as unknown as typeof fetch
  await userEvent.type(within(fold).getByLabelText('Email'), 'alex@example.com')
  await userEvent.click(within(fold).getByRole('button', { name: 'Send it' }))
  expect(await within(fold).findByRole('alert')).toHaveTextContent('We couldn’t send that just now')
  sent = true
  await userEvent.click(within(fold).getByRole('button', { name: 'Send it' }))
  expect(await within(fold).findByText('Sent. It’s in your inbox.')).toBeInTheDocument()
  expect(posts[1]).toMatchObject({ email: 'alex@example.com', marketingOptIn: false, sendBox: rows(true).map((r) => r.dataset.boxRow) })
})

it('keeps sharing and the giveaway for after the order', async () => {
  offer = everything()
  render(<StackReviewPage reducedMotion />)
  await ready()
  expect(screen.queryByRole('button', { name: /share your stack/i })).toBeNull()
})

import { test, expect } from '@playwright/test'
import { signUpViaApi, signInAtHub, newCustomer } from '../support/accounts'
import { subscribeFromQuiz } from '../support/quiz'
import { inspect, report } from '../support/inspect'

const AXE = 'node_modules/axe-core/axe.min.js'

/**
 * My Hub — where a member manages the plan they bought.
 *
 * In mock-payments mode a sign-in with no stored plan is handed the demo one
 * (see `src/lib/recharge/demo-seed.ts`), which is what makes the hub walkable
 * with no Stripe key. The empty-hub screen needs that seeding switched off and
 * is covered at the bottom, skipped unless the run asks for it.
 */

async function openHub(page: import('@playwright/test').Page) {
  await signUpViaApi(page)
  await page.goto('/myhub/stack')
  await expect(page.locator('[data-plan]')).toBeVisible({ timeout: 20_000 })
}

test.describe('the gate', () => {
  test('refuses a wrong password without saying which half was wrong', async ({ page }) => {
    const who = await signUpViaApi(page)
    await page.request.post('/api/auth/logout')
    await page.goto('/myhub')
    await page.getByLabel(/email/i).fill(who.email)
    await page.getByLabel(/password/i).fill('not-the-password')
    await page.getByRole('button', { name: /^Sign in/ }).click()
    await expect(page.getByText(/incorrect|not recognised|try again/i).first()).toBeVisible({ timeout: 15_000 })
  })

  test('signs a member in and shows their plan', async ({ page }) => {
    const who = await signUpViaApi(page)
    await page.request.post('/api/auth/logout')
    await signInAtHub(page, who)
    // Today first, with the way to the box; the plan's controls are on Stack.
    await expect(page.locator('[data-row="box"]')).toBeVisible({ timeout: 20_000 })
    await page.locator('[data-hub-tab="stack"]').or(page.locator('[data-hub-nav="stack"]')).filter({ visible: true }).click()
    await expect(page.locator('[data-plan]')).toBeVisible({ timeout: 20_000 })
  })
})

test.describe('Today', () => {
  test('fits two phone screens, with one blue button at most', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await signUpViaApi(page)
    await page.goto('/myhub')
    await expect(page.locator('[data-member-home]')).toBeVisible({ timeout: 20_000 })
    await expect(page.locator('[data-hub-tabbar] a')).toHaveText(['Today', 'Training', 'Stack', 'You'])
    const { height, blue } = await page.evaluate(() => ({
      height: document.documentElement.scrollHeight,
      blue: [...document.querySelectorAll('main a, main button')].filter((e) => getComputedStyle(e).backgroundColor === 'rgb(0, 212, 255)').length,
    }))
    expect(height).toBeLessThanOrEqual(844 * 2)
    expect(blue).toBeLessThanOrEqual(1)
  })

  test('every tab passes the accessibility check', async ({ page }) => {
    await signUpViaApi(page)
    for (const path of ['/myhub', '/myhub/stack', '/myhub/you', '/myhub/training']) {
      await page.goto(path)
      await expect(page.locator('main h1').first()).toBeVisible({ timeout: 20_000 })
      await page.waitForTimeout(800)
      await page.addScriptTag({ path: AXE })
      const violations = await page.evaluate(async () => {
        // The site-wide viewport tag is a whole-site setting, not these pages'.
        const axe = (window as unknown as { axe: { run: (ctx: unknown, opts: unknown) => Promise<{ violations: { id: string; nodes: { target: string[] }[] }[] }> } }).axe
        const r = await axe.run(document.querySelector('.hub-app'), { resultTypes: ['violations'] })
        return r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).slice(0, 4).join(', ')}`)
      })
      expect(violations, `axe on ${path}`).toEqual([])
    }
  })

  test('links from before the tabs still land in the right place', async ({ page }) => {
    await signUpViaApi(page)
    await page.goto('/myhub?billing=1')
    await expect(page).toHaveURL(/\/myhub\/stack/)
    await expect(page.locator('[data-billing-settings]')).toBeVisible({ timeout: 20_000 })
    await page.goto('/myhub#deals')
    await expect(page).toHaveURL(/\/myhub\/stack#deals/, { timeout: 20_000 })
  })
})

test.describe('the dashboard', () => {
  test('names the next box, the monthly amount and what it covers', async ({ page }) => {
    await openHub(page)

    const box = page.locator('[data-next-box]')
    await expect(box).toContainText('Next box')
    const pay = Number((await box.locator('[data-next-pay]').innerText()).match(/£(\d+\.\d{2})/)?.[1])
    await page.getByRole('button', { name: 'Billing and card' }).click()
    await expect(page.getByText(/HOW YOU’RE BILLED/i)).toBeVisible()
    await expect(page.getByText(/Next charge/i)).toBeVisible()

    // The figures have to add up: plan + delivery = next charge. Postage is its
    // own line when there is any (a plan under £20 a month); a plan of £20 or
    // more ships free, and then the headline figure is the plan on its own.
    const billing = await page.locator('body').innerText()
    const plan = Number((billing.match(/Monthly plan\s*£(\d+\.\d{2})/) ?? billing.match(/£(\d+\.\d{2})\/mo/))?.[1])
    const delivery = Number(billing.match(/Delivery\s*\+£(\d+\.\d{2})/)?.[1] ?? 0)
    const next = Number(billing.match(/Next charge\s*£(\d+\.\d{2})/)?.[1])
    expect(plan, `couldn't read the plan figure from:\n${billing.slice(0, 800)}`).toBeGreaterThan(0)
    expect((plan + delivery).toFixed(2)).toBe(next.toFixed(2))
    // One price: the card at the top says the same.
    expect(pay).toBe(next)
  })

  test('shows a delivery calendar of upcoming boxes', async ({ page }) => {
    await openHub(page)
    await page.getByRole('button', { name: 'Billing and card' }).click()
    await expect(page.getByText(/DELIVERY CALENDAR/i)).toBeVisible()
    const months = page.getByRole('button').filter({ hasText: /^(Next|Sept?|Oct|Nov|Dec|Jan|Feb|Mar|Apr|May|June?|July?|Aug)/ })
    expect(await months.count()).toBeGreaterThan(2)
  })

  test('offers the stack controls a member manages their plan with', async ({ page }) => {
    await openHub(page)
    await expect(page.getByRole('button', { name: 'Add product' })).toBeVisible()
    for (const name of ['Change', 'Skip', 'Pause']) await expect(page.locator('[data-next-box]').getByRole('button', { name, exact: true })).toBeVisible()
    // Each product once, and then a row each for the rest.
    await expect(page.locator('[data-stack-line]').first()).toContainText(/days? left|Comes|Due about now/)
    await expect(page.locator('[data-stack-rows] > li > div > button')).toHaveText([/Past orders/, /Billing and card/, /Terms/])
  })

  test('renders cleanly', async ({ page }) => {
    await openHub(page)
    const findings = await inspect(page)
    expect(report('/myhub', findings), report('/myhub', findings)).toBe('')
  })
})

test.describe('re-consent', () => {
  /**
   * The notice is dismissible on purpose: a member on the old terms who says
   * "not now" must keep a working hub rather than a blocked one.
   */
  test('is dismissible, and nothing stops working', async ({ page }) => {
    await openHub(page)
    // It waits in the Terms row, which says so.
    const terms = page.getByRole('button', { name: /^Terms/ })
    await expect(terms).toContainText('Updated', { timeout: 15_000 })
    await terms.click()
    await expect(page.getByText(/subscription terms have changed/i)).toBeVisible()
    await page.getByRole('button', { name: /Not now/ }).click()
    await expect(page.getByText(/subscription terms have changed/i)).toBeHidden()
    await expect(page.getByRole('button', { name: 'Add product' })).toBeVisible()
  })

  test('accepting records the consent and the notice does not come back', async ({ page }) => {
    await openHub(page)
    await page.getByRole('button', { name: /^Terms/ }).click()
    await page.getByRole('button', { name: /I’ve read these — accept/ }).click()
    await expect(page.getByText(/subscription terms have changed/i)).toBeHidden({ timeout: 15_000 })
    await page.reload()
    await expect(page.locator('[data-plan]')).toBeVisible({ timeout: 20_000 })
    await expect(page.getByText(/subscription terms have changed/i)).toBeHidden()
  })

  test('a stale terms version is rejected', async ({ page }) => {
    await openHub(page)
    const res = await page.request.post('/api/hub/consent', {
      data: { termsVersion: '1900-01-01', accepted: true },
    })
    expect(res.status()).toBeGreaterThanOrEqual(400)
  })
})

test.describe('the exit is a charge, so it is guarded like one', () => {
  test('cancelling while signed out is refused', async ({ page }) => {
    await page.goto('/quiz')
    const res = await page.request.post('/api/hub/subscription/cancel', {
      data: { expectedSettlement: 0 },
    })
    expect(res.status()).toBe(401)
  })

  test('a settlement figure the member did not agree to is refused', async ({ page }) => {
    await openHub(page)
    /* Posting a figure that disagrees with the server's must not charge the
       difference silently — either it is refused outright, or the plan owes
       nothing and £0 was the truth all along. */
    const res = await page.request.post('/api/hub/subscription/cancel', {
      data: { expectedSettlement: -999 },
    })
    expect(res.status(), 'a bogus settlement was accepted').toBeGreaterThanOrEqual(400)
  })
})

test.describe('a brand-new subscriber', () => {
  /**
   * The state the demo plan cannot show.
   *
   * Every other hub spec sees the seeded subscription, which is two months old,
   * so its lines read "Tell us how it's going". A plan created a minute ago is in
   * its first week and reads "New · week 1 of 6" — longer, and `Badge` is `shrink-0` with `white-space: nowrap`, so it
   * used to run out of the card and be sliced off mid-word by the card's rounded
   * overflow. Nothing in the static route sweep could reach it, because it only
   * exists for somebody who has just signed up.
   */
  test('sees a hub with nothing cut off', async ({ page }) => {
    const who = newCustomer('fresh')
    await subscribeFromQuiz(page, who)

    await page.goto('/myhub/stack')
    await expect(page.locator('[data-plan]')).toBeVisible({ timeout: 20_000 })

    // A first box is on its way, so each line has its whole supply left, or says when it comes. With billing open, the longest the page gets.
    await expect(page.locator('[data-stack-line]').first()).toContainText(/days left|Comes/)
    await page.getByRole('button', { name: 'Billing and card' }).click()

    const findings = await inspect(page)
    expect(report('/myhub (new subscriber)', findings), report('/myhub (new subscriber)', findings)).toBe('')
  })

  test('the delivery calendar boxes hold their own contents', async ({ page }) => {
    const who = newCustomer('fresh-cal')
    await subscribeFromQuiz(page, who)
    await page.goto('/myhub/stack')
    await expect(page.locator('[data-plan]')).toBeVisible({ timeout: 20_000 })
    await page.getByRole('button', { name: 'Billing and card' }).click()
    await expect(page.getByText(/DELIVERY CALENDAR/i)).toBeVisible()

    /* Each box is a `Button layout="stack"`. It used to be a default row-layout
       button carrying four stacked children, which laid them out side by side
       inside a 160px card and — being centred — spilled out of both edges at
       once, so the dates and prices were cut off left and right. */
    const boxes = page.getByRole('button').filter({ hasText: /^(Next|Sept?|Oct|Nov|Dec|Jan|Feb|Mar|Apr|May|June?|July?|Aug|Skipped)/ })
    expect(await boxes.count()).toBeGreaterThan(2)

    for (let i = 0; i < Math.min(3, await boxes.count()); i++) {
      const box = boxes.nth(i)
      const fits = await box.evaluate((el) => {
        const b = el.getBoundingClientRect()
        return Array.from(el.querySelectorAll('*')).every((child) => {
          const c = child.getBoundingClientRect()
          if (c.width === 0) return true
          return c.left >= b.left - 1 && c.right <= b.right + 1
        })
      })
      expect(fits, `delivery box ${i} has content outside its own edges`).toBe(true)
    }
  })
})

test.describe('the empty hub', () => {
  test.skip(
    process.env.HUB_DEMO_SUBSCRIPTION !== 'off',
    'needs HUB_DEMO_SUBSCRIPTION=off — otherwise every account is handed the demo plan',
  )

  test('a member with no plan is told so, and offered the quiz', async ({ page }) => {
    const who = await signUpViaApi(page, newCustomer('noplan'))
    await page.goto('/myhub')

    // Signed in, no plan — and the screen has to say both halves.
    await expect(page.getByText(/no plan on this account yet/i)).toBeVisible({ timeout: 20_000 })
    await expect(page.getByRole('link', { name: /Build your stack/ })).toBeVisible()
    await expect(page.getByRole('link', { name: /Buy from the shop once/ })).toBeVisible()

    /* The most useful sentence on the page: a plan lives with the address that
       paid for it, and the hub names the address it is actually showing — which
       is the answer to "I definitely subscribed and it isn't here". */
    await expect(page.getByText(who.email)).toBeVisible()

    const findings = await inspect(page)
    expect(report('/myhub (empty)', findings), report('/myhub (empty)', findings)).toBe('')
  })
})

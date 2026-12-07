import { test, expect, type Page } from '@playwright/test'
import { choosePlan, checkoutFromStack } from '../support/quiz'
import { founderSessionViaApi } from '../support/accounts'

/**
 * Goal ads send people to the shop (`/shop?goal=…`). The top of the shop is
 * about their goal, "Build my stack" opens the choice between the two quizzes
 * with the goal picked, and the order says where the visit started (the shop)
 * apart from which quiz built it.
 */

const PHONE = { width: 390, height: 844 }
test.use({ viewport: PHONE })

/** Server-rendered links: press until the address actually moves. */
async function follow(page: Page, link: ReturnType<Page['locator']>, to: RegExp) {
  await expect
    .poll(async () => {
      if (to.test(page.url())) return true
      await link.click({ timeout: 5_000 }).catch(() => {})
      return to.test(page.url())
    }, { timeout: 30_000, intervals: [500, 1000] })
    .toBe(true)
}

test('a goal link opens the shop on that goal, and Build my stack opens the choice with it picked', async ({ page }) => {
  await page.goto('/shop?goal=sleep&utm_source=meta&utm_content=test-shop')
  const banner = page.locator('[data-shop-goal-banner="sleep"]')
  await expect(banner.getByRole('heading', { name: 'A stack built around your Sleep better goal' })).toBeVisible({ timeout: 20_000 })
  await expect(banner).toContainText('Answer a few questions, or let Amp work it out.')
  await expect(banner.getByRole('button', { name: 'Clear the Sleep better filter' })).toBeVisible()

  await follow(page, banner.getByRole('link', { name: /Build my stack/ }), /\/quiz\?goal=sleep/)
  await expect(page.locator('[data-goal-selected]')).toHaveText(/Sleep better/)
  const quick = page.getByTestId('goal-start')
  const consult = page.getByTestId('goal-consult')
  await expect(quick).toContainText('Quick quiz · about 1 minute')
  await expect(consult).toContainText('Amp Consult · 1 to 6 minutes')
  await expect(consult).toHaveAttribute('href', '/consult?goal=sleep')
  // Equals: the same size, neither bigger.
  const [a, b] = [await quick.boundingBox(), await consult.boundingBox()]
  expect(a!.width).toBe(b!.width)
  expect(a!.height).toBe(b!.height)
  await expect(page.locator('[data-goal-browse]')).toHaveAttribute('href', '/shop?goal=sleep')
})

test('clearing the goal chip drops the filter and puts the usual banner back', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/shop?goal=muscle')
  const clear = page.getByRole('button', { name: 'Clear the Build muscle filter' })
  await expect(clear).toBeVisible({ timeout: 20_000 })
  await expect.poll(async () => {
    if (!(await clear.count())) return true
    await clear.click({ timeout: 2_000 }).catch(() => {})
    return (await clear.count()) === 0
  }, { timeout: 20_000 }).toBe(true)
  await expect(page.locator('[data-shop-goal-banner]')).toHaveCount(0)
  await expect(page.locator('[data-shop-quiz-tile]').getByRole('link', { name: /Build my stack/ })).toHaveAttribute('href', '/quiz')
  await expect(page).not.toHaveURL(/g=muscle|goal=/)
})

test('a goal chip on the home page banner opens the choice for that goal, not the quiz', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  const tile = page.locator('[data-shop-quiz-tile]')
  await expect(tile).toContainText('Quick quiz · about 1 minute')
  await expect(tile).toContainText('Amp Consult · 1 to 6 minutes')
  await follow(page, tile.getByRole('link', { name: 'Build muscle' }), /\/quiz\?goal=muscle/)
  await expect(page.getByTestId('goal-start')).toBeVisible()
  await expect(page.getByTestId('goal-consult')).toBeVisible()
})

test('an order from a shop goal link, built with the Amp Consult, says so', async ({ page }) => {
  await page.goto('/shop?goal=muscle&utm_source=meta&utm_medium=paid&utm_content=test-shop')
  await follow(page, page.locator('[data-shop-goal-banner]').getByRole('link', { name: /Build my stack/ }), /\/quiz\?goal=muscle/)
  await follow(page, page.getByTestId('goal-consult'), /\/consult\?goal=muscle/)

  // The consult's goals are broader: Build muscle is its Performance, already picked.
  await expect(page.locator('h1')).toHaveText(/what are you after/i, { timeout: 30_000 })
  await expect(page.getByRole('button', { name: /^Performance/ })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: 'Next', exact: true }).click()
  await page.getByRole('radio', { name: /^35–44/ }).click()
  await page.getByRole('radio', { name: /^Female/ }).click()
  await page.getByRole('button', { name: 'Next', exact: true }).click()
  for (let i = 0; i < 40; i++) {
    if (await page.getByRole('button', { name: 'What helps' }).count()) break
    const stop = page.getByRole('button', { name: 'See my results' })
    if (await stop.count()) { await stop.click(); continue }
    const turn = page.getByRole('button', { name: 'Work it out' })
    if (await turn.count()) { await turn.click(); continue }
    await page.getByRole('radiogroup').getByRole('radio').first().click()
  }
  await page.getByRole('button', { name: 'What helps' }).click()
  await page.getByRole('button', { name: 'Carry on' }).click()
  await page.getByRole('button', { name: /^Nothing yet/ }).click()
  await page.getByRole('button', { name: 'Next', exact: true }).click()
  await page.getByRole('radio', { name: /None of these$/ }).click()
  await page.getByRole('checkbox', { name: /^Use my answers here/ }).click()
  await page.getByRole('button', { name: 'Continue', exact: true }).click()
  await page.getByRole('button', { name: 'Looks right', exact: true }).click()
  await expect(page.locator('[data-built-from]')).toContainText('Amp Consult', { timeout: 30_000 })

  await choosePlan(page, 'oneoff')
  await checkoutFromStack(page)
  await expect(page.getByText(/on its way|Demo|demo|order/i).first()).toBeVisible({ timeout: 30_000 })

  await founderSessionViaApi(page)
  const { orders } = await (await page.request.get('/api/portal/orders')).json()
  expect(orders[0].attribution).toMatchObject({ utm_content: 'test-shop', route: 'shop', goal: 'muscle', built: 'amp-consult' })
})

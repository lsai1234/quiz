import { test, expect } from '@playwright/test'
import { answerAllQuestions, choosePlan, checkoutFromStack, REVEAL_HEADING, seeMyBox } from '../support/quiz'
import { founderSessionViaApi } from '../support/accounts'

/**
 * The ad links (`docs` setup guide, "Ad links"). Each one lands on its own
 * screen with the main button on a phone's first screen, and the order that
 * follows says which ad it came from.
 */

const PHONE = { width: 390, height: 844 }

test.describe('ad landing', () => {
  test.use({ viewport: PHONE })

  test('utm_content survives the quick quiz into the order', async ({ page }) => {
    await page.goto('/quiz?goal=muscle&utm_source=meta&utm_medium=paid&utm_campaign=e2e&utm_content=test-123')
    await expect(page.getByRole('heading', { name: 'Build muscle? We’ll build your box' })).toBeVisible()

    const start = page.getByTestId('goal-start')
    const box = await start.boundingBox()
    expect(box && box.y + box.height, 'Start is below the first screen').toBeLessThanOrEqual(PHONE.height)

    // Server-rendered: press until React has the handler and the questions open.
    const firstStep = page.locator('[data-quick-step]')
    await expect
      .poll(
        async () => {
          if (await firstStep.count()) return true
          await start.click({ timeout: 5_000 }).catch(() => {})
          return (await firstStep.count()) > 0
        },
        { timeout: 30_000, intervals: [250, 500, 1000] },
      )
      .toBe(true)

    await answerAllQuestions(page)
    await seeMyBox(page)
    await expect(page.getByRole('heading', { name: REVEAL_HEADING })).toBeVisible({ timeout: 45_000 })
    await expect(page.locator('[data-built-from]')).toContainText('quick quiz')

    await choosePlan(page, 'oneoff')
    await checkoutFromStack(page)
    await expect(page.getByText(/on its way|Demo|demo|order/i).first()).toBeVisible({ timeout: 30_000 })

    await founderSessionViaApi(page)
    const { orders } = await (await page.request.get('/api/portal/orders')).json()
    expect(orders[0].attribution).toMatchObject({ utm_content: 'test-123', route: 'quick-quiz', goal: 'muscle' })
  })

  test('/quiz with no goal opens on the first question, with the shop in reach', async ({ page }) => {
    await page.goto('/quiz?utm_source=meta')
    await expect(page.getByRole('heading', { name: 'What do you want?' })).toBeVisible()
    await expect(page.locator('[data-goal-pick]').first()).toBeVisible()
    await expect(page.locator('[data-chooser-start]')).toBeDisabled()
    await expect(page.locator('[data-chooser-shop]')).toHaveAttribute('href', '/shop')
  })

  test('up to three goals, and the first leads', async ({ page }) => {
    await page.goto('/quiz')
    const start = page.locator('[data-chooser-start]')
    // Server-rendered: press until React has the handler.
    const muscle = page.locator('[data-goal-pick="muscle"]')
    await expect
      .poll(async () => {
        if ((await muscle.getAttribute('aria-pressed')) === 'true') return true
        await muscle.click()
        return (await muscle.getAttribute('aria-pressed')) === 'true'
      }, { timeout: 30_000 })
      .toBe(true)
    await page.locator('[data-goal-pick="energy"]').click()
    await page.locator('[data-goal-pick="immune"]').click()
    // That's three: the rest wait until one comes off.
    await expect(page.locator('[data-goal-pick][aria-pressed="false"]').first()).toBeDisabled()
    await start.click()
    await expect(page.locator('[data-quick-step="week"]')).toBeVisible()
    await page.locator('[data-quick-back]').click()
    await expect(page.locator('[data-goal-pick][aria-pressed="true"]')).toHaveCount(3)
  })

  test('an unknown goal falls back to the chooser', async ({ page }) => {
    await page.goto('/quiz?goal=not-a-goal')
    await expect(page.locator('[data-chooser]')).toBeVisible()
  })

  test('/consult opens the Amp Consult with its length', async ({ page }) => {
    await page.goto('/consult?goal=sleep')
    await expect(page.locator('.amp-consult')).toBeVisible({ timeout: 30_000 })
    await expect(page.locator('[data-consult-length]')).toContainText('1 to 6 minutes')
  })

  test('/hub goes to the one hub page with the ad’s tags, and an email’s link to the members’ hub', async ({ page }) => {
    await page.goto('/hub?utm_source=meta&utm_content=hub-1&fbclid=abc')
    await expect(page).toHaveURL(/\/shop\/hub\?utm_source=meta&utm_content=hub-1&fbclid=abc$/)
    await expect(page.getByRole('heading', { level: 1, name: 'The member hub' })).toBeVisible()
    await page.goto('/hub')
    await expect(page).toHaveURL(/\/shop\/hub$/)
    const email = await page.request.get('/hub?change=line-1', { maxRedirects: 0 })
    expect(email.headers().location).toContain('/myhub?change=line-1')
  })

  test('an invalid ?code= does nothing', async ({ page }) => {
    await page.goto('/quiz?code=NOT-A-REAL-CODE')
    await expect(page.locator('[data-chooser]')).toBeVisible()
    await page.waitForTimeout(1500)
    await expect(page.locator('[data-code-applied]')).toHaveCount(0)
  })
})

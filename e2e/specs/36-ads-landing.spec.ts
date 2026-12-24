import { test, expect } from '@playwright/test'
import { answerAllQuestions, choosePlan, checkoutFromStack, REVEAL_HEADING } from '../support/quiz'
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
    await expect(page.getByRole('heading', { name: /A stack for your .*muscle.* goal/i })).toBeVisible()

    const start = page.getByTestId('goal-start')
    const box = await start.boundingBox()
    expect(box && box.y + box.height, 'Start is below the first screen').toBeLessThanOrEqual(PHONE.height)

    // Server-rendered: press until React has the handler and the questions open.
    const firstStep = page.getByRole('button', { name: /^Continue|^Pick at least|^Skip/ })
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
    await expect(page.locator('[data-goal-chip]')).toContainText('Build muscle')

    await answerAllQuestions(page)
    await page.getByRole('button', { name: 'Build my stack' }).click()
    await expect(page.getByRole('heading', { name: REVEAL_HEADING })).toBeVisible({ timeout: 45_000 })
    await expect(page.locator('[data-built-from]')).toContainText('quick quiz')

    await choosePlan(page, 'oneoff')
    await checkoutFromStack(page)
    await expect(page.getByText(/on its way|Demo|demo|order/i).first()).toBeVisible({ timeout: 30_000 })

    await founderSessionViaApi(page)
    const { orders } = await (await page.request.get('/api/portal/orders')).json()
    expect(orders[0].attribution).toMatchObject({ utm_content: 'test-123', route: 'quick-quiz', goal: 'muscle' })
  })

  test('/quiz with no goal is the chooser', async ({ page }) => {
    await page.goto('/quiz?utm_source=meta')
    await expect(page.getByRole('heading', { name: 'How do you want to build your stack?' })).toBeVisible()
    await expect(page.getByText('Quick quiz · about 1 minute')).toBeVisible()
    await expect(page.locator('[data-goal-pick]')).toHaveCount(15)
    await expect(page.locator('[data-chooser-shop]')).toHaveAttribute('href', '/shop')
  })

  test('the chooser takes several goals into the quiz', async ({ page }) => {
    await page.goto('/quiz')
    const start = page.locator('[data-chooser-start]')
    await expect(start).toBeDisabled()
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
    await page.locator('[data-goal-pick="focus"]').click()
    await expect(start).toHaveText('Continue with 3 goals')
    await start.click()
    const chips = page.locator('[data-goal-chip]')
    await expect(chips).toContainText('Build muscle')
    await expect(chips).toContainText('More energy')
    await expect(chips).toContainText('Focus')
    // Focus has a follow-up of its own, so that comes first; then the rest of the quiz.
    await expect(page.getByRole('heading', { name: 'A bit more about your goals' })).toBeVisible()
    await chips.getByRole('button', { name: 'Add another goal' }).click()
    await expect(page.getByRole('button', { name: 'Continue with 3 goals' })).toBeVisible()
  })

  test('adding training goals to an everyday one keeps it', async ({ page }) => {
    await page.goto('/quiz?goal=immune&start=quiz')
    await page.getByRole('button', { name: 'Add another goal' }).click()
    await page.getByRole('button', { name: 'Add training goals too' }).click()
    await page.getByRole('button', { name: 'Build muscle' }).click()
    await expect(page.getByRole('button', { name: 'Continue with 2 goals' })).toBeVisible()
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

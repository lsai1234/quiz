import { test, expect, type Page } from '@playwright/test'
import { answerAllQuestions, REVEAL_HEADING, startQuiz } from '../support/quiz'

/**
 * The health question on the Quick quiz's last screen (Article 9).
 *
 * Most people tap "None of these" and nothing about their health is asked for
 * or kept. Only "Yes, some do" opens the list and the permission, and nothing
 * is used without it. Pregnancy, kidney and liver conditions stop the quiz:
 * no box is suggested.
 */

async function toHealth(page: Page) {
  await startQuiz(page)
  await answerAllQuestions(page)
}
const next = (page: Page) => page.locator('[data-quick-next]')
const consent = (page: Page) => page.locator('[data-quick-consent]')

test('"None of these" is one tap, and no permission is asked for', async ({ page }) => {
  await toHealth(page)
  await expect(consent(page)).toHaveCount(0)
  await expect(next(page)).toBeEnabled()
  await next(page).click()
  await expect(page.getByRole('heading', { name: REVEAL_HEADING })).toBeVisible({ timeout: 45_000 })
})

test('"Yes, some do" asks which, and asks in words on its own unticked box', async ({ page }) => {
  await toHealth(page)
  await page.getByRole('radio', { name: /Yes, some do/ }).click()
  await expect(consent(page)).not.toBeChecked()
  const words = await page.locator('[data-quick-step]').innerText()
  expect(words).toMatch(/health information/i)
  expect(words).toMatch(/never share it, use it for marketing or send it to AI/i)
  // Never bundled with the terms, or a newsletter.
  expect(words).not.toMatch(/\bterms\b|subscription|newsletter/i)
  await expect(page.getByRole('link', { name: 'How we use it' })).toHaveAttribute('href', '/legal/health-data')
  await expect(page.getByRole('link', { name: 'Privacy notice' })).toHaveAttribute('href', '/legal/privacy')
})

test('a health answer goes nowhere without the permission', async ({ page }) => {
  await toHealth(page)
  await page.getByRole('radio', { name: /Yes, some do/ }).click()
  await page.getByRole('button', { name: 'Pregnant, breastfeeding or trying' }).or(page.getByRole('checkbox', { name: 'Pregnant, breastfeeding or trying' })).first().click()
  await expect(next(page)).toBeDisabled()
  const saved = await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }))
  expect(saved).not.toMatch(/pregnan/i)
})

test('pregnancy stops the quiz: no box, who to ask, and a way to change the answer', async ({ page }) => {
  await toHealth(page)
  await page.getByRole('radio', { name: /Yes, some do/ }).click()
  await page.getByRole('button', { name: 'Pregnant, breastfeeding or trying' }).or(page.getByRole('checkbox', { name: 'Pregnant, breastfeeding or trying' })).first().click()
  await consent(page).check()
  await next(page).click()
  await expect(page.getByRole('heading', { name: 'Let’s pause here' })).toBeVisible()
  await expect(page.getByText(/midwife, GP or pharmacist/)).toBeVisible()
  await expect(page.locator('[data-box]')).toHaveCount(0)
  await page.getByRole('button', { name: 'Change my answer' }).click()
  await expect(page.locator('[data-quick-step="safety"]')).toBeVisible()
})

test('the two legal pages render', async ({ page }) => {
  await page.goto('/legal/health-data')
  await expect(page.getByText('Using your health answers')).toBeVisible()

  await page.goto('/legal/privacy')
  await expect(page.getByText('Privacy notice').first()).toBeVisible()
  const body = await page.locator('body').innerText()
  expect(body).toContain('Your rights')
  expect(body).toContain('How long we keep it')
  expect(body).toContain('Information Commissioner')
})

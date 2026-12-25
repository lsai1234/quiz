import { test, expect } from '@playwright/test'
import { answerAllQuestions, answerScreen, completeQuiz, currentStep, startQuiz, QUIZ_NAME, REVEAL_HEADING } from '../support/quiz'

test('performance: the quiz runs start to finish and builds a box with their name on it', async ({ page }) => {
  await completeQuiz(page, 'performance')
  await expect(page.getByRole('heading', { name: REVEAL_HEADING })).toContainText(`${QUIZ_NAME}’s box`)
  await expect(page.locator('[data-you-picked]')).toContainText('build muscle')
  await expect(page.locator('[data-box-row][data-on="true"]').first()).toBeVisible()
})

test('sleep: one more question, and the count says so', async ({ page }) => {
  await startQuiz(page, 'wellbeing')
  await expect(page.locator('[data-quick-step="follow-up"]')).toBeVisible()
  await expect(page.locator('[data-quick-progress]')).toHaveText(/^2 of 7$/)
  await completeQuiz(page, 'wellbeing')
})

test('Back keeps the answer, on the screen and with the phone’s own Back', async ({ page }) => {
  await startQuiz(page)
  await answerScreen(page)
  await page.locator('[data-quick-next]').click()
  await expect(page.locator('[data-quick-step="avoid"]')).toBeVisible()
  await page.locator('[data-quick-back]').click()
  await expect(page.locator('[data-quick-step="week"]')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Gym', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await page.locator('[data-quick-next]').click()
  await expect(page.locator('[data-quick-step="avoid"]')).toBeVisible()
  await page.goBack()
  await expect(page.locator('[data-quick-step="week"]')).toBeVisible()
})

test('"Change my answers" on the results goes back in with everything still answered', async ({ page }) => {
  await completeQuiz(page)
  await page.locator('[data-change-answers]').click()
  await expect(page.locator('[data-quick-step="week"]')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Gym', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await answerAllQuestions(page)
  await page.getByRole('button', { name: 'See my box' }).click()
  await expect(page.getByRole('heading', { name: REVEAL_HEADING })).toBeVisible({ timeout: 45_000 })
})

test('under 18: it stops there, keeps nothing, and can be put right', async ({ page }) => {
  await startQuiz(page)
  for (let i = 0; i < 5 && (await currentStep(page)) !== 'personal'; i++) {
    const at = await currentStep(page)
    await answerScreen(page)
    await page.locator('[data-quick-next]').click()
    await expect.poll(() => currentStep(page)).not.toBe(at)
  }
  await page.getByRole('radio', { name: 'Under 18' }).click()
  await page.locator('[data-quick-next]').click()
  await expect(page.getByRole('heading', { name: 'Come back at 18' })).toBeVisible()
  await expect(page.locator('[data-box]')).toHaveCount(0)
  await page.getByRole('button', { name: 'Change my answer' }).click()
  await expect(page.locator('[data-quick-step="personal"]')).toBeVisible()
})

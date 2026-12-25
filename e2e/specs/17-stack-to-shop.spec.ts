import { test, expect, type Page } from '@playwright/test'
import { completeQuiz, REVEAL_HEADING } from '../support/quiz'

/**
 * Leaving a stack to buy its products one at a time.
 *
 * The reveal sells a stack. Some people want two of the five, and until this
 * flow existed their only door was "Swap products" — which still ends in a
 * stack — so they left with nothing.
 *
 * The door is deliberately quiet, and it can cost them a partner code's
 * discount: a partner code works on stacks and subscriptions, not on single
 * products off the shelf. That trade is stated before it is made, and the shop
 * offers a way back to the stack for as long as the tab holds it. All three of
 * those are what these tests are for — a door that silently cost somebody 25%
 * would be worse than no door.
 */

test('the landing page offers the shop to somebody who does not want a quiz', async ({ page }) => {
  await page.goto('/quiz')
  const link = page.locator('[data-chooser-shop]')
  await expect(link).toBeVisible()
  await link.click()
  await expect(page).toHaveURL(/\/(shop)?$/)
  await expect(page.getByRole('combobox').first()).toBeVisible()
})

test.describe('the door out of a box', () => {
  /** Inside a product's details: buy that one from the shop instead. */
  async function openDoor(page: Page) {
    await page.locator('[data-box-row] button').nth(1).click()
    const door = page.getByRole('button', { name: 'Buy this one separately' })
    await door.scrollIntoViewIfNeeded()
    await door.click()
  }

  test('is offered quietly, states what it costs, and keeps the box', async ({ page }) => {
    await completeQuiz(page)
    await expect(page.getByRole('button', { name: /separately/i })).toHaveCount(0)
    await openDoor(page)
    await expect(page.getByText(/in your shop basket/i)).toBeVisible()
    await expect(page.getByRole('button', { name: /never mind/i })).toBeVisible()

    await page.getByRole('link', { name: /take me to the shop/i }).click()
    await expect(page).toHaveURL(/\/shop/)
    // That one product and nothing else.
    await expect(page.getByRole('button', { name: /open basket/i })).toContainText('1')

    // The box is not gone: the bar is the way back, with no quiz to redo.
    await expect(page.getByText('Your stack', { exact: true })).toBeVisible()
    await page.getByRole('link', { name: /back to it/i }).click()
    await expect(page.getByRole('heading', { name: REVEAL_HEADING })).toBeVisible({ timeout: 20_000 })

    // Back in the shop under their own steam, the bar doesn't follow them.
    await page.goto('/shop')
    await expect(page.getByText('Your stack', { exact: true })).toHaveCount(0)
  })
})

import path from 'node:path'
import { test, expect } from '@playwright/test'
import { FOUNDER_NO_ORDER as WHO } from '../support/accounts'

/**
 * A founder login on the member hub's own sign-in screen (`/myhub`): it opens
 * that founder's member hub with no order, and nothing of the Founders Hub.
 * Set FOUNDER_SHOTS to a folder to keep a screenshot.
 */
test('a founder signs in at /myhub with their founder login', async ({ page }) => {
  test.setTimeout(90_000)
  await page.goto('/myhub')
  const form = page.locator('form').filter({ has: page.getByLabel(/password/i) })
  await form.getByLabel(/email/i).fill(WHO.email)
  await form.getByLabel(/password/i).fill('not-the-password')
  await form.getByRole('button', { name: /sign in/i }).click()
  await expect(page.getByText('Incorrect email or password')).toBeVisible()
  await form.getByLabel(/password/i).fill(WHO.password)
  await form.getByRole('button', { name: /sign in/i }).click()

  await expect(page.locator('[data-member-home]')).toBeVisible({ timeout: 45_000 })
  await page.goto('/myhub/you')
  const pass = page.locator('[data-hub-pass]')
  await expect(pass).toContainText('Founder', { timeout: 45_000 })
  await expect(pass).toContainText('No order needed')
  // The Founders Hub still asks for its own sign-in.
  expect((await page.request.get('/api/portal/offer')).status()).toBe(401)
  if (process.env.FOUNDER_SHOTS) await page.screenshot({ path: path.join(process.env.FOUNDER_SHOTS, 'founder-hub.png'), fullPage: true })

  // Still in after a reload.
  await page.reload()
  await expect(pass).toBeVisible({ timeout: 30_000 })
})

import { test, expect, type Page } from '@playwright/test'
import { founderSessionViaApi } from '../support/accounts'

/**
 * A member runs their own programme: types weights in the workout, adds sets,
 * their own exercises and sessions, sets doses, reorders and moves by keyboard,
 * puts a habit on Today, and turns a reminder on. On sample members, as a founder.
 */
test.setTimeout(240_000)

async function open(page: Page, view: string) {
  await page.goto(`/api/portal/test-views/open?view=${view}`)
}
/** A sheet closed with a step back in history; wait for that before going anywhere. */
const settled = (page: Page) => page.waitForFunction(() => !window.history.state?.chrgdBack)

test('the workout, the week and a session are theirs to change', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await founderSessionViaApi(page)
  await open(page, 'training-workout')
  await expect(page.locator('[data-workout]')).toBeVisible({ timeout: 60_000 })
  const warm = page.locator('[data-workout-warmup-done]')
  if (await warm.isVisible()) await warm.click()

  // Type a weight, add a set; the next set carries it on.
  await page.locator('[data-kg="1"]').fill('62.5')
  await page.locator('[data-reps="1"]').fill('9')
  await page.locator('[data-add-set]').click()
  await page.locator('[data-workout-done]').click()
  await expect(page.locator('[data-workout-rest]')).toBeVisible()
  await expect(page.locator('[data-kg="2"]')).toHaveValue('62.5')
  await page.locator('[data-workout-skip]').click()

  // Later, then swapped for one of their own, then finished early.
  const now = page.locator('[data-workout-exercise]')
  const was = await now.getAttribute('data-workout-exercise')
  await page.locator('[data-workout-later]').click()
  await expect(now).not.toHaveAttribute('data-workout-exercise', was!)
  await page.locator('[data-workout-swap-open]').click()
  await page.locator('[data-exercise-picker] input').fill('Tyre flip')
  await page.locator('[data-own-exercise-add]').click()
  await expect(page.locator('[data-workout-exercise^="my-tyre"]')).toBeVisible()
  await page.locator('[data-workout-skip-exercise]').click()
  await page.locator('[data-workout-early]').click()
  await expect(page.locator('[data-workout-finished]')).toBeVisible()
  await page.locator('[data-workout-finish]').click()

  // Any activity, any length.
  await page.locator('[data-add]').click()
  await page.locator('[data-add-activity]').click()
  await page.getByRole('radio', { name: 'Saturday' }).click()
  await page.getByLabel('What is it?').fill('Padel')
  await page.getByLabel('Minutes').fill('90')
  await page.locator('[data-add-save]').click()
  await expect(page.locator('[data-session]', { hasText: 'Padel' })).toBeVisible()
  await settled(page)

  // Their own empty session, filled from the library.
  await page.locator('[data-add]').click()
  await page.locator('[data-add-gym]').click()
  await page.getByRole('radio', { name: 'Saturday' }).click()
  await page.getByRole('radio', { name: 'My own, empty' }).click()
  await page.getByLabel('What do you call it?').fill('Arms')
  await page.locator('[data-add-save]').click()
  for (const q of ['curl', 'row']) {
    await page.locator('[data-add-exercise]').click()
    await page.locator('[data-exercise-picker] input').fill(q)
    await page.locator('[data-pick]').first().click()
  }
  await page.locator('[data-edit-session]').click()
  await page.locator('[data-dose-open]').first().click()
  await page.getByLabel('Sets', { exact: true }).fill('5')
  await page.locator('[data-dose-save]').click()
  await expect(page.locator('[data-dose-open]').first()).toContainText('5')

  // Reordered from the keyboard, not only by dragging.
  const order = () => page.locator('[data-edit]').evaluateAll((x) => x.map((e) => (e as HTMLElement).dataset.edit))
  const before = await order()
  expect(before).toHaveLength(2)
  await page.locator('[data-edit] button[aria-keyshortcuts]').first().focus()
  await page.keyboard.press('ArrowDown')
  await expect.poll(order).toEqual([...before].reverse())
})

test('Today keeps their own things, in their order', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await founderSessionViaApi(page)
  await open(page, 'hub-monthly')
  await expect(page.locator('[data-today]')).toBeVisible({ timeout: 60_000 })
  const mine = page.locator('[data-today-item^="my-"]', { hasText: 'Walk the dog' })
  await page.locator('[data-today-add]').click()
  await page.getByLabel('What is it?').fill('Walk the dog')
  await page.locator('[data-today-add-save]').click()
  await expect(mine).toBeVisible()
  await mine.getByRole('button').click()
  await expect(mine).toHaveAttribute('data-done', /true|^$/)
  await settled(page)
  await page.reload()
  await expect(mine).toBeVisible()
})

test('reminders are off until a member turns one on', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  // The browser's side of push, stood in for: there's no push service in a test.
  await page.addInitScript(() => {
    let permission = 'default'
    Object.defineProperty(Notification, 'permission', { get: () => permission })
    Notification.requestPermission = async () => (permission = 'granted') as NotificationPermission
    const sub = {
      endpoint: 'https://fcm.googleapis.com/fcm/send/e2e',
      toJSON: () => ({ endpoint: 'https://fcm.googleapis.com/fcm/send/e2e', keys: { p256dh: 'BOr1Z3l5d3Rr2u8W', auth: 'k8JV6sjdbhAi' } }),
      unsubscribe: async () => (localStorage.removeItem('e2e-sub'), true),
    } as unknown as PushSubscription
    PushManager.prototype.getSubscription = async () => (localStorage.getItem('e2e-sub') ? sub : null)
    PushManager.prototype.subscribe = async () => (localStorage.setItem('e2e-sub', '1'), sub)
  })
  await founderSessionViaApi(page)
  await open(page, 'hub-monthly')
  await page.goto('/myhub/you')
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute('href', '/myhub.webmanifest')
  const training = page.locator('[data-remind="training"]')
  await expect(training).not.toBeChecked({ timeout: 30_000 })
  await training.click()
  await expect(training).toBeChecked()
  await expect(page.locator('[data-remind="replies"]')).not.toBeChecked()
  await page.reload()
  await expect(training).toBeChecked()
  await page.locator('[data-remind-stop]').click()
  await expect(training).not.toBeChecked()
})

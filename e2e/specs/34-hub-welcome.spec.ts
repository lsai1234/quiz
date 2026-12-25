import { readFileSync } from 'node:fs'
import path from 'node:path'
import { test, expect, type Page } from '@playwright/test'
import { founderSessionViaApi, signUpViaApi } from '../support/accounts'
import { completeQuiz } from '../support/quiz'

/**
 * "Set up your hub": the first time in the hub, as its own experience. After
 * an order the hub sends them into it; each step saves through the hub's own
 * routes (their day, the readiness questions, their week); the trainer is
 * introduced; the last screen says where everything lives and the hub stops
 * offering it. "Do this later" leaves at any point and the hub's home offers
 * the rest. Set TRAINING_SHOTS to a folder to keep screenshots.
 */
test.setTimeout(240_000)

const AXE = readFileSync(path.join(process.cwd(), 'node_modules/axe-core/axe.min.js'), 'utf8')
const SHOTS = process.env.TRAINING_SHOTS

async function audit(page: Page, where: string) {
  await page.addScriptTag({ content: AXE })
  await page.waitForTimeout(500)
  const violations = await page.evaluate(async () => {
    const axe = (window as unknown as { axe: { run: (ctx: unknown, opts: unknown) => Promise<{ violations: { id: string; help: string; nodes: { target: string[] }[] }[] }> } }).axe
    const root = document.querySelector('main') ?? document
    const r = await axe.run(root, { resultTypes: ['violations'] })
    return r.violations.map((v) => `${v.id}: ${v.help} — ${v.nodes.map((n) => n.target.join(' ')).slice(0, 3).join(', ')}`)
  })
  expect(violations, `axe on ${where}`).toEqual([])
}

async function shot(page: Page, name: string) {
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `${name}.png`), fullPage: true })
}

async function orderAsNewMember(page: Page) {
  await signUpViaApi(page)
  await completeQuiz(page)
  await page.locator('[data-box] [data-box-cta]').click()
  await expect(page.locator('[data-guide-link]')).toBeVisible({ timeout: 30_000 })
}

test.beforeAll(async ({ browser }) => {
  const page = await browser.newPage()
  await founderSessionViaApi(page)
  expect((await page.request.post('/api/portal/offer', { data: { services: { training: true } } })).status()).toBe(200)
  const set = await page.request.post('/api/portal/trainer', {
    data: { on: true, trainer: { name: 'Sam', role: 'Co-founder · fitness expert', bio: 'I train five days a week and check every plan in your hub.', replyHours: 24, dailyLimit: 5 } },
  })
  expect(set.status()).toBe(200)
  await page.close()
})

test.afterAll(async ({ browser }) => {
  const page = await browser.newPage()
  await founderSessionViaApi(page)
  await page.request.post('/api/portal/trainer', { data: { on: false } })
  await page.request.post('/api/portal/offer', { data: { services: { training: false } } })
  await page.close()
})

test('after an order, the hub sets itself up a step at a time', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await orderAsNewMember(page)

  // Arriving from the order: straight into the setup, with the arrival's own words.
  await page.goto('/myhub?welcome=1')
  await expect(page).toHaveURL(/\/myhub\/welcome\?from=arrived/, { timeout: 30_000 })
  const flow = page.locator('[data-welcome-flow]')
  await expect(flow).toHaveAttribute('data-welcome-step', 'hello', { timeout: 30_000 })
  await expect(flow.locator('[data-hub-welcome]')).toBeVisible()
  await expect(flow.locator('[data-hub-welcome]')).not.toContainText('below')
  // One line per step, each a bar of the cell: their day, the questions, their week, the trainer.
  await expect(flow.locator('[data-welcome-list] li')).toHaveCount(4)
  await expect(flow.locator('[data-welcome-list]')).toContainText('Meet Sam')
  await audit(page, 'hello')
  await shot(page, '20-welcome-hello')
  await page.locator('[data-welcome-start]').click()

  // Their day: the times, the days, saved to their guide.
  await expect(flow).toHaveAttribute('data-welcome-step', 'day')
  await expect(page.locator('[data-welcome-title]')).toBeFocused()
  await expect(flow.getByRole('progressbar')).toBeVisible()
  // Back and forward again keeps what they chose.
  await page.locator('[data-welcome-back]').click()
  await expect(flow).toHaveAttribute('data-welcome-step', 'hello')
  await page.locator('[data-welcome-start]').click()
  const day = page.locator('[data-welcome-day]')
  await day.getByLabel('You get up at').selectOption({ label: '6:30am' })
  for (const d of ['Monday', 'Wednesday', 'Friday']) {
    const b = day.getByRole('button', { name: d })
    if ((await b.getAttribute('aria-pressed')) !== 'true') await b.click()
  }
  for (const d of ['Tuesday', 'Thursday', 'Saturday', 'Sunday']) {
    const b = day.getByRole('button', { name: d })
    if ((await b.getAttribute('aria-pressed')) === 'true') await b.click()
  }
  // Weekends are different: a lie-in and a late night, drawn as their week, with a note when a night is short.
  await day.getByRole('radio', { name: /Weekends/ }).click()
  await expect(day.locator('[data-day-fields]')).toHaveAttribute('data-day-pattern', 'weekend')
  const weekend = day.getByRole('group', { name: 'Saturday and Sunday' })
  await weekend.getByLabel('You get up at').selectOption({ label: '9:30am' })
  await weekend.getByLabel('You go to bed at').selectOption({ label: '1am' })
  await expect(day.locator('[data-week-row]')).toHaveCount(2)
  await expect(day.locator('[data-day-note="short-night"]')).toContainText('Sunday night')
  await expect(day.locator('[data-day-note="big-swing"]')).toContainText('3 hours')
  await audit(page, 'day')
  await shot(page, '21-welcome-day')
  await page.locator('[data-welcome-day-save]').click()

  // The readiness questions, then their week, filled in from their answers and their day.
  await expect(flow).toHaveAttribute('data-welcome-step', 'ready')
  const ready = page.locator('[data-readiness]')
  for (let i = 0; i < 7; i++) await ready.locator(`[data-question="${i}"]`).getByRole('radio', { name: 'No' }).click()
  await shot(page, '22-welcome-ready')
  await page.locator('[data-ready]').click()

  await expect(flow).toHaveAttribute('data-welcome-step', 'setup', { timeout: 20_000 })
  const setup = page.locator('[data-setup]')
  await setup.getByRole('radio', { name: /A gym/ }).click()
  await setup.getByRole('radio', { name: /^Some/ }).click()
  await audit(page, 'setup')
  await shot(page, '23-welcome-setup')
  await page.locator('[data-build]').click()

  // Meet the trainer: who they are, that they're real, and how to ask for a change.
  await expect(flow).toHaveAttribute('data-welcome-step', 'trainer', { timeout: 30_000 })
  await expect(page.locator('[data-welcome-trainer]')).toContainText('Sam')
  await expect(page.locator('[data-welcome-trainer]')).toContainText('A real person')
  await expect(page.locator('[data-welcome-checking]')).toContainText('Sam is checking your new plan')
  await expect(flow).toContainText('Not liking this? Tell Sam')
  await audit(page, 'trainer')
  await shot(page, '24-welcome-trainer')
  await page.locator('[data-welcome-next]').click()

  // Done: where everything lives, and the hub stops offering the setup.
  await expect(flow).toHaveAttribute('data-welcome-step', 'done')
  await expect(page.locator('[data-welcome-places] li')).toHaveCount(3)
  await audit(page, 'done')
  await page.waitForTimeout(1200)
  // Charged: the cell is the mark, and its light and sparks stay inside the page.
  await expect(page.locator('.system-cell[data-charged="true"]')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
  await shot(page, '25-welcome-done')
  await page.locator('[data-welcome-finish]').click()
  await expect(page).toHaveURL(/\/myhub$/)
  await expect(page.locator('[data-member-home]')).toBeVisible({ timeout: 20_000 })
  await expect(page.locator('[data-welcome-card]')).toHaveCount(0)

  // What they set is in the hub: the plan, and the guide at their times.
  await page.goto('/myhub/training')
  await expect(page.locator('[data-session-type="strength"]').first()).toBeVisible({ timeout: 20_000 })
})

test('"Do this later": the hub offers the rest, and "I’ll do it myself" puts it away', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await orderAsNewMember(page)
  await page.goto('/myhub/welcome')
  await expect(page.locator('[data-welcome-flow]')).toHaveAttribute('data-welcome-step', 'hello', { timeout: 30_000 })
  await page.locator('[data-welcome-later]').click()

  await expect(page).toHaveURL(/\/myhub$/)
  const card = page.locator('[data-welcome-card]')
  await expect(card).toBeVisible({ timeout: 20_000 })
  await shot(page, '26-welcome-card')
  await expect(card.locator('[data-welcome-card-go]')).toHaveAttribute('href', '/myhub/welcome')
  await card.locator('[data-welcome-card-dismiss]').click()
  await expect(card).toHaveCount(0)
  await page.reload()
  await expect(page.locator('[data-member-home]')).toBeVisible({ timeout: 20_000 })
  await expect(page.locator('[data-welcome-card]')).toHaveCount(0)

  // Arriving again later doesn't send them back in once they've said no.
  await page.goto('/myhub?welcome=1')
  await expect(page.locator('[data-hub-welcome]')).toBeVisible({ timeout: 20_000 })
  await expect(page).toHaveURL(/\/myhub$/)
})

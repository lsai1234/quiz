import { readFileSync } from 'node:fs'
import path from 'node:path'
import { test, expect, type Page } from '@playwright/test'
import { founderSessionViaApi, signUpViaApi } from '../support/accounts'
import { pickKit, takeThePlan } from '../support/hub'
import { completeQuiz } from '../support/quiz'

/**
 * The first time in the hub. After an order the hub sends them into the
 * training setup, in the words of how they came: what they're after, their
 * days, the week. Built, they land on Today, where their day can be set, and
 * meet the trainer on the plan. "Do this later" leaves, and Today offers it
 * until it's done or put away. Set TRAINING_SHOTS to a folder to keep
 * screenshots.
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

test('after an order, four short screens make a training week', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await orderAsNewMember(page)

  // Arriving from the order: straight into the setup, with the arrival's own words.
  await page.goto('/myhub?welcome=1')
  await expect(page).toHaveURL(/\/myhub\/welcome\?from=arrived/, { timeout: 30_000 })
  const setup = page.locator('[data-setup]')
  await expect(setup).toHaveAttribute('data-setup-step', 'goals', { timeout: 30_000 })
  await expect(setup.locator('[data-hub-welcome]')).toBeVisible()
  await expect(setup.locator('[data-hub-welcome]')).not.toContainText('below')
  await setup.locator('[data-goals-picker]').getByRole('button', { name: /^Run more/ }).click()
  await expect(setup.getByRole('progressbar')).toHaveAttribute('aria-valuetext', /1 of 4/)
  await audit(page, 'goals')
  await shot(page, '20-welcome-goals')
  await setup.locator('[data-setup-next]').click()

  // Running, with no race. Back and forward again keeps what they chose.
  await expect(setup).toHaveAttribute('data-setup-step', 'run')
  await expect(page.locator('[data-setup-title]')).toBeFocused()
  await setup.getByRole('radio', { name: /^5 km/ }).click()
  await page.locator('[data-setup-back]').click()
  await expect(setup).toHaveAttribute('data-setup-step', 'goals')
  await setup.locator('[data-setup-next]').click()
  await expect(setup.getByRole('radio', { name: /^5 km/ })).toBeChecked()
  await audit(page, 'run')
  await shot(page, '21-welcome-run')
  await setup.locator('[data-setup-next]').click()

  await pickKit(page)
  await audit(page, 'days')
  await shot(page, '22-welcome-days')
  await setup.locator('[data-setup-next]').click()

  // The week already there: a line opens to move it.
  const first = setup.locator('[data-setup-week] [data-session]').first()
  await first.locator('button').click()
  const sheet = page.getByRole('dialog')
  await expect(sheet.getByRole('radiogroup', { name: 'Which day?' })).toBeVisible()
  await audit(page, 'a session')
  await page.keyboard.press('Escape')
  await expect(sheet).toBeHidden()
  await audit(page, 'week')
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
  await shot(page, '23-welcome-week')
  await takeThePlan(page)

  // Straight to Today, which stops offering it.
  await expect(page).toHaveURL(/\/myhub$/, { timeout: 30_000 })
  await expect(page.locator('[data-member-home]')).toBeVisible({ timeout: 20_000 })
  await expect(page.locator('[data-welcome-card]')).toHaveCount(0)

  // Their day is set from Today, when they want to: weekends different, with a note when a night is short.
  await page.goto('/myhub?set=day')
  const day = page.getByRole('dialog', { name: 'Your day' })
  await day.getByLabel('You get up at').selectOption({ label: '6:30am' })
  await day.getByRole('radio', { name: /Weekends/ }).click()
  await expect(day.locator('[data-day-fields]')).toHaveAttribute('data-day-pattern', 'weekend')
  const weekend = day.getByRole('group', { name: 'Saturday and Sunday' })
  await weekend.getByLabel('You get up at').selectOption({ label: '9:30am' })
  await weekend.getByLabel('You go to bed at').selectOption({ label: '1am' })
  await expect(day.locator('[data-day-note="short-night"]')).toContainText('Sunday night')
  await expect(day.locator('[data-day-note="big-swing"]')).toContainText('3 hours')
  await shot(page, '24-day')
  await day.getByRole('button', { name: 'Save my day' }).click()
  await expect(day).toBeHidden()

  // The plan: their runs in it, and the trainer introduced there.
  await page.goto('/myhub/training')
  await expect(page.locator('[data-session-type="strength"]').first()).toBeVisible({ timeout: 20_000 })
  await expect(page.locator('[data-running]')).toContainText('Just keep it going')
  await expect(page.locator('main')).toContainText('Sam is checking your plan')
})

test('"Do this later": the hub offers the rest, and "I’ll do it myself" puts it away', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await orderAsNewMember(page)
  await page.goto('/myhub/welcome')
  await expect(page.locator('[data-setup]')).toHaveAttribute('data-setup-step', 'goals', { timeout: 30_000 })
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

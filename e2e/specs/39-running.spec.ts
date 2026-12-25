import { readFileSync } from 'node:fs'
import path from 'node:path'
import { test, expect, type Page } from '@playwright/test'
import { founderSessionViaApi } from '../support/accounts'
import { openHub, pickKit, takeThePlan } from '../support/hub'

/**
 * Running in the hub: with no race, rolling on; an event set with the first plan (the distance, a time, the
 * day, how often), a race that's too close, the weeks worked out around the gym
 * days; then, part-way through, a run opened and logged, the progress page, the
 * calendar, and changing and stopping it.
 * Set RUNNING_SHOTS to a folder to keep screenshots of each screen.
 */
test.setTimeout(180_000)

const AXE = readFileSync(path.join(process.cwd(), 'node_modules/axe-core/axe.min.js'), 'utf8')
const SHOTS = process.env.RUNNING_SHOTS

async function audit(page: Page, where: string) {
  await page.addScriptTag({ content: AXE })
  await page.waitForTimeout(500)
  const violations = await page.evaluate(async () => {
    const axe = (window as unknown as { axe: { run: (ctx: unknown, opts: unknown) => Promise<{ violations: { id: string; help: string; nodes: { target: string[] }[] }[] }> } }).axe
    const root = document.querySelector('[role="dialog"]') ?? document.querySelector('main') ?? document
    const r = await axe.run(root, { resultTypes: ['violations'] })
    return r.violations.map((v) => `${v.id}: ${v.help} — ${v.nodes.map((n) => n.target.join(' ')).slice(0, 3).join(', ')}`)
  })
  expect(violations, `axe on ${where}`).toEqual([])
}

const fits = async (page: Page, where: string) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `sideways scroll on ${where}`).toBeLessThanOrEqual(0)

async function shot(page: Page, name: string) {
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `${name}.png`), fullPage: true })
}

const inDays = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10)

test.beforeAll(async ({ browser }) => {
  const page = await browser.newPage()
  await founderSessionViaApi(page)
  expect((await page.request.post('/api/portal/offer', { data: { services: { training: true } } })).status()).toBe(200)
  await page.close()
})

test.afterAll(async ({ browser }) => {
  const page = await browser.newPage()
  await founderSessionViaApi(page)
  await page.request.post('/api/portal/offer', { data: { services: { training: false } } })
  await page.close()
})

test('a member sets an event with their first plan, and it is planned around their gym days', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 })
  // Opening the hub gives a mock account its order.
  await openHub(page)
  await page.goto('/myhub/training')
  const setup = page.locator('[data-setup]')
  await expect(setup).toBeVisible({ timeout: 30_000 })
  await setup.locator('[data-goals-picker]').getByRole('button', { name: /^Run more/ }).click()
  await setup.locator('[data-setup-next]').click()

  // The event, where they are now, a time.
  await setup.getByRole('radio', { name: /^Train for an event/ }).click()
  await setup.getByRole('radio', { name: 'Half marathon' }).click()
  await expect(page.locator('[data-setup-next]')).toBeDisabled()
  await setup.getByRole('radio', { name: /^10 km/ }).click()
  await setup.getByRole('radio', { name: /^A time/ }).click()
  const target = setup.locator('[data-time="target"]')
  await target.getByLabel('Hours').fill('1')
  await target.getByLabel('Minutes').fill('55')

  // Three weeks away is too close: it says so, with the soonest that works.
  await setup.locator('[data-run-date]').fill(inDays(21))
  await expect(setup.locator('[data-run-problem="too-soon"]')).toContainText('needs at least')
  await expect(page.locator('[data-setup-next]')).toBeDisabled()
  await setup.locator('[data-run-date]').fill(inDays(16 * 7))
  await expect(setup.locator('[data-run-outcome]')).toContainText(/That’s 1[67] weeks to/)
  await setup.getByRole('radio', { name: '4 runs a week' }).click()
  await setup.getByRole('button', { name: 'Pick the days, or add a recent time' }).click()
  await expect(setup.locator('[data-run-days] [aria-pressed="true"]')).toHaveCount(4)
  await fits(page, 'setup')
  await audit(page, 'setup')
  await shot(page, '1-setup')
  await setup.locator('[data-setup-next]').click()
  await pickKit(page)
  await setup.locator('[data-setup-next]').click()
  await takeThePlan(page)

  const card = page.locator('[data-week] [data-running]')
  await expect(card).toContainText('Half marathon in 1:55:00', { timeout: 30_000 })
  await expect(page.locator('[data-session-type="strength"]').first()).toBeVisible()
  await card.getByRole('button', { name: 'See every week' }).click()
  await expect(card.locator('[data-run-weeks] > li').last()).toContainText('Race week')
  await fits(page, 'week')
  await audit(page, 'week')
  await shot(page, '2-week')
})

test('three runs a week with no race: it rolls on, a run of their own counts, and running is one of their goals', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await openHub(page)
  await page.goto('/myhub/training')
  const setup = page.locator('[data-setup]')
  await expect(setup).toBeVisible({ timeout: 30_000 })
  await setup.locator('[data-goals-picker]').getByRole('button', { name: /^Run more/ }).click()
  await setup.locator('[data-setup-next]').click()
  await setup.getByRole('radio', { name: /^Go further/ }).click()
  await setup.getByRole('radio', { name: /^5 km/ }).click()
  await setup.getByRole('radio', { name: '3 runs a week' }).click()
  await expect(setup.locator('[data-run-outcome]')).toContainText('it rolls on until you change it')
  await audit(page, 'no race')
  await setup.locator('[data-setup-next]').click()
  await pickKit(page)
  await setup.locator('[data-setup-next]').click()
  await expect(setup.locator('[data-setup-week] [data-session^="r-"]')).toHaveCount(3)
  await takeThePlan(page)

  const card = page.locator('[data-week] [data-running]')
  await expect(card).toContainText('Go further', { timeout: 30_000 })
  await expect(page.locator('[data-goal-pick="run"]')).toContainText('Go further')
  await card.locator('[data-run-own]').click()
  const sheet = page.getByRole('dialog')
  await sheet.getByLabel(/Distance/).fill('6.4')
  await audit(page, 'a run of their own')
  await sheet.locator('[data-run-own-save]').click()
  await expect(sheet).toBeHidden()
  await expect(card.locator('[data-run-now="further"]')).toContainText('6.4 km')
  await shot(page, '5-no-race')

  // Off their goals, and the runs are out of the week.
  await page.locator('[data-goals-open]').first().click()
  await sheet.locator('[data-goals-picker]').getByRole('button', { name: /^Run more/ }).click()
  await audit(page, 'goals')
  await sheet.locator('[data-goals-save]').click()
  await expect(card).toHaveCount(0)
  await expect(page.locator('[data-session^="r-"]')).toHaveCount(0)
})

test('part-way there: a run opened and logged, the progress, the calendar, then changed and stopped', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await founderSessionViaApi(page)
  await page.goto('/api/portal/test-views/open?view=training-running')
  const card = page.locator('[data-running]')
  await expect(card).toContainText('Running, week 6 of 14', { timeout: 60_000 })
  // The sample bar floats over the page; it isn't part of it.
  await page.addStyleTag({ content: 'nextjs-portal{display:none!important}' })

  // Sunday's long run, however far through the week today is.
  const long = page.locator('[data-session="r-6"]')
  await expect(long).toContainText('Long run')
  await long.locator('[data-open-session]').click()
  const sheet = page.getByRole('dialog')
  await expect(sheet.locator('[data-run-steps]')).toContainText('a km')
  await audit(page, 'a run')
  await shot(page, '3-run')
  await sheet.locator('[data-run-km]').fill('13.2')
  await sheet.locator('[data-run-time]').fill('1:26:00')
  await sheet.locator('[data-run-log]').click()
  await expect(sheet.locator('[data-run-result="done"]')).toContainText('You ran 13.2 km in 1:26:00 (6:31 a km).')
  await page.keyboard.press('Escape')
  await expect(sheet).toBeHidden()
  await expect(long).toHaveAttribute('data-done', 'true')

  const ics = await (await page.request.get('/api/hub/training/calendar')).text()
  expect(ics).toContain('SUMMARY:Race day: Half marathon')
  expect(ics).toContain('RRULE:FREQ=WEEKLY')

  await page.goto('/myhub/training/progress')
  const progress = page.locator('[data-run-progress]')
  await expect(progress).toContainText('13.2 km', { timeout: 30_000 })
  await expect(progress.locator('[data-milestone="first"]')).toHaveAttribute('data-milestone-done', 'true')
  await fits(page, 'progress')
  await audit(page, 'progress')
  await shot(page, '4-progress')

  // Fewer runs, from the week they've reached; then none.
  await page.goto('/myhub/training')
  await page.locator('[data-run-change]').click()
  await expect(sheet.locator('[data-run-outcome]')).toContainText('You carry on from week 6 of 14.')
  await audit(page, 'the running goal')
  await sheet.getByRole('radio', { name: '2 runs a week' }).click()
  await sheet.locator('[data-run-save]').click()
  await expect(sheet).toBeHidden()
  await expect(card).toContainText('Running, week 6 of 14')
  await page.locator('[data-run-change]').click()
  await sheet.locator('[data-run-stop]').click()
  await expect(sheet.getByRole('alertdialog')).toBeVisible()
  await sheet.locator('[data-run-stop-yes]').click()
  await expect(sheet).toBeHidden()
  await expect(card).toHaveCount(0)
  await expect(page.locator('[data-goal-pick="run"]')).toHaveCount(0)
  await expect(page.locator('[data-session-type="strength"]').first()).toBeVisible()
})

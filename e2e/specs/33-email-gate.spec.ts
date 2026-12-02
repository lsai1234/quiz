import { expect, test, type Browser } from '@playwright/test'
import { readFileSync } from 'fs'
import path from 'path'
import { founderSessionViaApi } from '../support/accounts'
import { answerAllQuestions, REVEAL_HEADING, startQuiz } from '../support/quiz'

/**
 * The email test (Settings → The quiz → "Email before the stack"): switched on
 * by a founder, a visitor pinned to the asked group gives an email before the
 * stack shows, and one pinned to the open group goes straight to it. axe on
 * the gate, colour contrast included. The test is always switched off again,
 * so no other spec ever meets the gate.
 */

const AXE = readFileSync(path.join(process.cwd(), 'node_modules/axe-core/axe.min.js'), 'utf8')

async function setTest(browser: Browser, on: boolean) {
  const context = await browser.newContext()
  const page = await context.newPage()
  await founderSessionViaApi(page)
  const res = await page.request.post('/api/portal/email-gate', { data: { settings: { on, share: 25 } } })
  expect(res.ok()).toBe(true)
  await context.close()
}

test.describe('the email test', () => {
  test.describe.configure({ mode: 'serial' })
  test.beforeAll(async ({ browser }) => setTest(browser, true))
  test.afterAll(async ({ browser }) => setTest(browser, false))

  test('asked: an email before the stack, then the stack', async ({ page }) => {
    await page.goto('/quiz?emailGate=asked')
    await startQuiz(page)
    await answerAllQuestions(page)
    await page.getByRole('button', { name: 'Build my stack' }).click()

    const gate = page.locator('[data-stack-email-gate]')
    await expect(gate).toBeVisible({ timeout: 45_000 })
    await expect(page.getByRole('heading', { name: 'Pop your email in to see it' })).toBeVisible()
    await expect(page.locator('[data-box]')).toHaveCount(0)
    // News and offers: unticked.
    await expect(gate.getByRole('checkbox')).not.toBeChecked()

    await page.addScriptTag({ content: AXE })
    const violations = await page.evaluate(async () => {
      const axe = (window as unknown as { axe: { run: (ctx: unknown) => Promise<{ violations: { id: string; nodes: { target: string[] }[] }[] }> } }).axe
      const r = await axe.run(document.querySelector('[data-stack-email-gate]'))
      return r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)
    })
    expect(violations).toEqual([])
    const shots = process.env.ROUND_SHOTS
    if (shots) await page.screenshot({ path: path.join(shots, 'email-gate.png'), fullPage: true })

    // No way past without an address.
    await page.getByRole('button', { name: 'Show my stack' }).click()
    await expect(gate.getByRole('alert')).toBeVisible()

    await page.getByLabel('Email').fill('e2e-gate@example.com')
    await page.getByRole('button', { name: 'Show my stack' }).click()
    await expect(page.getByRole('heading', { name: REVEAL_HEADING })).toBeVisible({ timeout: 30_000 })
    await expect(page.locator('[data-stack-email-gate]')).toHaveCount(0)
  })

  test('open: straight to the stack', async ({ page }) => {
    await page.goto('/quiz?emailGate=open')
    await startQuiz(page)
    await answerAllQuestions(page)
    await page.getByRole('button', { name: 'Build my stack' }).click()
    await expect(page.getByRole('heading', { name: REVEAL_HEADING })).toBeVisible({ timeout: 45_000 })
    await expect(page.locator('[data-stack-email-gate]')).toHaveCount(0)
  })

  test('the founders see the two groups side by side', async ({ page }) => {
    await founderSessionViaApi(page)
    await page.goto('/founderhub/settings/quiz')
    const panel = page.locator('[data-email-gate-settings]')
    await expect(panel).toBeVisible({ timeout: 30_000 })
    await expect(panel.getByRole('heading', { name: 'Email before the stack' })).toBeVisible()
    await expect(panel.getByRole('columnheader', { name: 'Asked' })).toBeVisible()
    await expect(panel.getByRole('columnheader', { name: 'Straight to it' })).toBeVisible()
    const shots = process.env.ROUND_SHOTS
    if (shots) await panel.screenshot({ path: path.join(shots, 'email-gate-panel.png') })
  })

  test('and compare them step by step in Analytics', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await founderSessionViaApi(page)
    await page.goto('/founderhub/analytics?range=24h&tab=tests')
    // The visits above are minutes old: count again rather than read a cached report.
    await page.getByRole('button', { name: 'Recount' }).click()
    const test = page.locator('[data-compare="email"]')
    await expect(test).toBeVisible({ timeout: 60_000 })
    await expect(test).toContainText('On · 25% asked')
    const groups = test.locator('[data-compare-groups]')
    await expect(groups).toContainText('Asked')
    await expect(groups).toContainText('Straight to it')
    await expect(test.locator('[data-compare-step]')).toHaveCount(4)
    await expect(test.locator('[data-compare-step="Gave an email"]')).toContainText('Not asked')

    await test.getByRole('radio', { name: /Lost at each step/ }).click()
    await expect(test.getByRole('radio', { name: /Lost at each step/ })).toHaveAttribute('aria-checked', 'true')
    await expect(page.locator('[data-brought-in]')).toContainText('Money per visit')
    await expect(page).toHaveURL(/tab=tests/)
    const shots = process.env.ROUND_SHOTS
    if (shots) await page.screenshot({ path: path.join(shots, 'email-gate-analytics.png'), fullPage: true })
  })
})

import { readFileSync } from 'node:fs'
import path from 'node:path'
import { test, expect, type Page } from '@playwright/test'
import { founderSessionViaApi } from '../support/accounts'

/**
 * The Founders Hub's Analytics, a tab at a time: the overview's figures plot
 * when they're picked, each tab keeps its place in the URL, a breakdown reads
 * on the measure picked, and every tab passes axe, colour contrast included.
 * Set TRAINING_SHOTS to a folder to keep screenshots.
 */
test.setTimeout(180_000)

const AXE = readFileSync(path.join(process.cwd(), 'node_modules/axe-core/axe.min.js'), 'utf8')
const SHOTS = process.env.TRAINING_SHOTS

async function audit(page: Page, where: string) {
  if (!(await page.evaluate(() => 'axe' in window))) await page.addScriptTag({ content: AXE })
  await page.waitForTimeout(400)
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

test('analytics: a tab per question, the figure picked is the one plotted', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await founderSessionViaApi(page)
  await page.goto('/founderhub/analytics?range=90d&internal=1')

  const kpis = page.getByRole('region', { name: 'Headline figures' })
  await expect(kpis).toBeVisible({ timeout: 60_000 })
  await expect(kpis.locator('[data-kpi="started"]')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('[data-trend="started"]')).toBeVisible()
  await audit(page, 'overview')
  await shot(page, '30-analytics-overview')

  // Pick another figure: the chart follows, and so does the URL.
  await kpis.locator('[data-kpi="finished"]').click()
  await expect(kpis.locator('[data-kpi="finished"]')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('[data-trend="finished"]')).toBeVisible()
  await expect(page).toHaveURL(/plot=finished/)

  // Where they leave: still with us, or lost at each step.
  await page.getByRole('tab', { name: 'Drop-off' }).click()
  await expect(page).toHaveURL(/tab=journey/)
  const funnel = page.locator('[data-funnel]')
  await expect(funnel).toHaveAttribute('data-funnel', 'kept')
  await page.locator('[data-analytics-tab="journey"]').getByRole('radio', { name: /Lost at each step/ }).click()
  await expect(funnel).toHaveAttribute('data-funnel', 'lost')
  await audit(page, 'drop-off')
  await shot(page, '31-analytics-journey')

  await page.getByRole('tab', { name: 'Quiz time' }).click()
  await expect(page).toHaveURL(/tab=time/)
  await audit(page, 'quiz time')

  // Who they are: a group, and a measure read against everyone.
  await page.getByRole('tab', { name: 'People' }).click()
  const people = page.locator('[data-analytics-tab="people"]')
  await people.getByRole('radio', { name: 'Devices' }).click()
  await expect(people.locator('[data-breakdown="devices"]')).toBeVisible()
  await people.getByRole('radio', { name: 'Bought' }).click()
  await expect(people).toContainText('Bought, of those who started')
  await audit(page, 'people')
  await shot(page, '32-analytics-people')

  await page.getByRole('tab', { name: 'Tests' }).click()
  await expect(page).toHaveURL(/tab=tests/)
  await audit(page, 'tests')
  await shot(page, '33-analytics-tests')

  // A reload lands where they were.
  await page.reload()
  await expect(page.getByRole('tab', { name: 'Tests' })).toHaveAttribute('aria-selected', 'true', { timeout: 60_000 })
  await page.getByRole('tab', { name: 'Overview' }).click()
  await expect(page.locator('[data-kpi="finished"]')).toHaveAttribute('aria-pressed', 'true')
})

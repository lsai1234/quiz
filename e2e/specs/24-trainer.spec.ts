import { readFileSync } from 'node:fs'
import path from 'node:path'
import { test, expect, type Page } from '@playwright/test'
import { founderSessionViaApi, signUpViaApi } from '../support/accounts'
import { completeQuiz } from '../support/quiz'

/**
 * The trainer, end to end: a founder names the trainer and switches it on;
 * the results page's box shows the member hub, trainer first; after the
 * order, the member builds a plan (the trainer checks it), then says an
 * exercise is too hard ("Not liking this? Tell Sam"); the founders approve the
 * suggested change; the member sees "Updated by Sam". General questions are
 * closed. Set TRAINING_SHOTS to keep screenshots.
 */
test.setTimeout(240_000)

const AXE = readFileSync(path.join(process.cwd(), 'node_modules/axe-core/axe.min.js'), 'utf8')
const SHOTS = process.env.TRAINING_SHOTS

async function audit(page: Page, where: string, scope?: string) {
  await page.addScriptTag({ content: AXE })
  await page.waitForTimeout(500)
  const violations = await page.evaluate(async (sel) => {
    const axe = (window as unknown as { axe: { run: (ctx: unknown, opts: unknown) => Promise<{ violations: { id: string; help: string; nodes: { target: string[] }[] }[] }> } }).axe
    const root = (sel && document.querySelector(sel)) ?? document.querySelector('[role="dialog"]') ?? document.querySelector('main') ?? document
    const r = await axe.run(root, { resultTypes: ['violations'] })
    return r.violations.map((v) => `${v.id}: ${v.help} — ${v.nodes.map((n) => n.target.join(' ')).slice(0, 3).join(', ')}`)
  }, scope ?? null)
  expect(violations, `axe on ${where}`).toEqual([])
}

async function shot(page: Page, name: string) {
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `${name}.png`), fullPage: true })
}

test.afterAll(async ({ browser }) => {
  const page = await browser.newPage()
  await founderSessionViaApi(page)
  await page.request.post('/api/portal/trainer', { data: { on: false } })
  await page.request.post('/api/portal/offer', { data: { services: { training: false } } })
  await page.close()
})

test('a member tells the trainer an exercise is too hard; the founders approve the change', async ({ page, browser }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await founderSessionViaApi(page)
  const set = await page.request.post('/api/portal/trainer', {
    data: { on: true, trainer: { name: 'Sam', role: 'Co-founder · fitness expert', bio: 'I train five days a week and coach the plan in your hub.', replyHours: 24, dailyLimit: 5 } },
  })
  expect(set.status()).toBe(200)
  expect((await page.request.post('/api/portal/offer', { data: { services: { training: true } } })).status()).toBe(200)

  // The results page: the member hub card after the products, the trainer at its head, and in what the box comes with.
  const who = await signUpViaApi(page)
  await completeQuiz(page)
  const box = page.locator('[data-box]')
  const card = box.locator('[data-hub-card]')
  await expect(card).toBeVisible()
  await expect(card.locator('[data-hub-card-trainer]')).toContainText('Changes checked by Sam')
  await expect(card.locator('[data-hub-card-trainer]')).toContainText('Real person')
  await expect(box.locator('[data-box-services] [data-service="trainer"]')).toBeVisible()
  await expect(box.locator('[data-hub-preview-trainer]')).toContainText('Plans checked by Sam, a real fitness expert')
  await expect(box.locator('[data-rewards-track]')).toBeVisible()
  // The box this feature owns; the page's landmarks and viewport tag are the layout's.
  await audit(page, 'results', '[data-box]')

  await box.locator('[data-box-cta]').click()
  await expect(page.locator('[data-guide-link]')).toBeVisible({ timeout: 30_000 })

  // The hub: the trainer's card leads to the plan, where feedback starts. General questions are closed.
  await page.goto('/myhub')
  const trainerCard = page.locator('[data-trainer-card]')
  await expect(trainerCard).toBeVisible({ timeout: 20_000 })
  await expect(page.locator('[data-hub-tab="trainer"]')).toBeVisible()
  expect((await page.request.post('/api/hub/trainer', { data: { text: 'How heavy should I go?' } })).status()).toBe(410)
  await trainerCard.locator('[data-trainer-open]').click()

  // Every plan is checked: built, it waits for the trainer.
  const ready = page.locator('[data-readiness]')
  await expect(ready).toBeVisible({ timeout: 20_000 })
  for (let i = 0; i < 7; i++) await ready.locator(`[data-question="${i}"]`).getByRole('radio', { name: 'No' }).click()
  await page.locator('[data-ready]').click()
  const setup = page.locator('[data-setup]')
  await setup.getByRole('radio', { name: /A gym/ }).click()
  await setup.getByRole('radio', { name: /^Some/ }).click()
  await page.locator('[data-build]').click()
  await expect(page.locator('[data-plan-check="waiting"]')).toContainText('Sam is checking your plan', { timeout: 30_000 })

  // "Not liking this? Tell Sam" on an exercise: too hard, with a few words.
  await page.locator('[data-session-type="strength"] [data-open-session]').first().click()
  const sheet = page.locator('[role="dialog"]')
  const first = sheet.locator('[data-exercise]').first()
  const exerciseId = await first.getAttribute('data-exercise')
  await first.locator('[data-tell-trainer-open]').click()
  const form = first.locator('[data-feedback-form]')
  await expect(form).toBeVisible()
  await form.locator('[data-feedback-reason="too-hard"]').click()
  await expect(form.locator('[data-feedback-reason="too-hard"]')).toHaveAttribute('aria-pressed', 'true')
  await form.getByLabel(/Anything to add/).fill('My form goes on the last set.')
  await audit(page, 'feedback form')
  await shot(page, '10-feedback-form')
  await form.locator('[data-feedback-send]').click()
  await expect(first.locator('[data-tell-trainer-sent]')).toContainText('Sam has it')
  await expect(first.locator('[data-tell-trainer-sent]')).toContainText('Your plan stays as it is')
  await shot(page, '11-feedback-sent')
  await page.keyboard.press('Escape')

  // The Founders Hub: the feedback waits with a suggested change; a founder approves it.
  const founders = await browser.newPage({ viewport: { width: 1280, height: 900 } })
  await founderSessionViaApi(founders)
  await founders.goto('/founderhub/trainer')
  await expect(founders.locator('[data-trainer-waiting-count]')).toBeVisible({ timeout: 20_000 })
  const row = founders.locator('[data-inbox-row]').filter({ hasText: who.email })
  await expect(row).toContainText('Plan feedback')
  await row.locator('[data-open-thread]').click()
  const decision = founders.locator(`[data-feedback-decision]`).first()
  await expect(decision).toBeVisible({ timeout: 20_000 })
  await expect(decision).toContainText('Too hard')
  await expect(decision).toContainText('My form goes on the last set.')
  await expect(decision.locator('[data-feedback-suggestion]')).toContainText('sets to')
  await expect(decision.getByLabel('Your note to them')).toHaveValue(/I’ve made a change to your plan/)
  await audit(founders, 'feedback decision', '[data-feedback-decision]')
  if (SHOTS) await founders.screenshot({ path: path.join(SHOTS, '12-founders-decision.png'), fullPage: true })
  await decision.locator('[data-feedback-decide="change"]').click()
  await expect(founders.locator('[data-feedback-decision]')).toHaveCount(0)
  await expect(founders.locator('[data-thread-feedback="changed"]')).toBeVisible()

  // The plan check, too.
  await founders.goto('/founderhub/trainer')
  const plan = founders.locator('[data-plan-row]').filter({ hasText: who.email })
  await expect(plan).toBeVisible({ timeout: 20_000 })
  await plan.getByLabel('A note for them (optional)').fill('Good week. Keep the first squat sets light.')
  await plan.locator('[data-check-plan]').click()
  await expect(plan).toBeHidden()
  await founders.close()

  // The member: "Updated by Sam" on the exercise, and in the thread with the note.
  await page.reload()
  await expect(page.locator('[data-plan-check="checked"]')).toContainText('Checked by Sam', { timeout: 20_000 })
  await page.locator('[data-session-type="strength"] [data-open-session]').first().click()
  await expect(page.locator(`[role="dialog"] [data-exercise="${exerciseId}"] [data-changed-by]`)).toContainText('Updated by Sam')
  await audit(page, 'updated exercise')
  await shot(page, '13-updated-by-sam')
  await page.keyboard.press('Escape')
  // The sheet's own step in the browser's history goes with it.
  await page.waitForFunction(() => !window.history.state?.chrgdBack)

  await page.goto('/myhub/trainer')
  const chat = page.locator('[data-trainer-chat]')
  await expect(chat).toBeVisible({ timeout: 20_000 })
  await expect(chat.locator('[data-trainer-real]')).toContainText('Sam decides what to change, by hand')
  await expect(chat.locator('[data-feedback-state="changed"]')).toContainText('Updated by Sam')
  // The change's note, then the plan check's note after it.
  await expect(chat.locator('[data-message="trainer"]', { hasText: 'I’ve made a change to your plan' })).toBeVisible()
  await expect(chat.locator('[data-message="trainer"]').last()).toContainText('Keep the first squat sets light')
  await expect(chat.locator('[data-trainer-composer]')).toHaveCount(0)
  await audit(page, 'trainer page')
  await shot(page, '14-trainer-page')
})

import path from 'node:path'
import { test, expect, type Page } from '@playwright/test'
import { founderSessionViaApi } from '../support/accounts'
import { REVEAL_HEADING } from '../support/quiz'

/**
 * Test views (Founders Hub → Settings → Test views): a founder opens screens
 * with sample data. Each opens with the test-view banner, sample members land
 * in their hub state, and leaving puts the browser back on the live site.
 * Set TEST_VIEW_SHOTS to keep screenshots.
 */
test.setTimeout(240_000)
const SHOTS = process.env.TEST_VIEW_SHOTS

async function shot(page: Page, name: string) {
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `${name}.png`), fullPage: true })
}

test('a founder opens test views and leaves', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await founderSessionViaApi(page)

  await page.goto('/founderhub/settings/test-views')
  await expect(page.locator('[data-test-views]')).toBeVisible()
  await expect(page.locator('[data-test-view="hub-day10"]')).toBeVisible()
  await shot(page, 'settings')

  // A sample member: a one-off buyer ten days in, with the banner.
  await page.goto('/api/portal/test-views/open?view=hub-day10')
  await expect(page).toHaveURL(/\/myhub$/)
  await expect(page.locator('[data-test-view-banner]')).toContainText('Test view · sample data')
  await expect(page.locator('[data-member-home]')).toBeVisible({ timeout: 30_000 })
  await page.goto('/myhub/you')
  await expect(page.locator('[data-hub-pass]')).toContainText('80 days left')
  await shot(page, 'hub-day10')

  // A monthly subscriber.
  await page.goto('/api/portal/test-views/open?view=hub-monthly')
  await expect(page.locator('[data-member-home]')).toBeVisible({ timeout: 30_000 })
  await page.goto('/myhub/you')
  await expect(page.locator('[data-hub-pass]')).toContainText('Monthly member')

  // A sample person's results page, built in the tab.
  await page.goto('/api/portal/test-views/open?view=results-gym')
  await expect(page.getByRole('heading', { name: REVEAL_HEADING })).toBeVisible({ timeout: 30_000 })
  await expect(page.locator('[data-test-view-banner]')).toBeVisible()
  await shot(page, 'results-gym')

  // The trainer inbox with sample members in place of real ones.
  await page.goto('/api/portal/test-views/open?view=trainer-waiting')
  await page.goto('/founderhub/trainer?samples=1')
  await expect(page.locator('[data-trainer-inbox]')).toContainText('Sample members')
  // Its plan feedback waits with a suggested change: badged on the row, and ready to approve, amend or keep.
  const waitingRow = page.locator('[data-inbox-row]', { hasText: 'trainer-waiting@' })
  await expect(waitingRow).toContainText('Plan feedback')
  await waitingRow.locator('button').click()
  const decision = page.locator('[data-feedback-decision]').first()
  await expect(decision).toBeVisible()
  await expect(decision.locator('[data-feedback-suggestion]')).toContainText('sets to')
  await expect(page.locator('[data-answer]')).toHaveCount(0)
  await shot(page, 'trainer-feedback')

  // Every email, drawn and never sent.
  await page.goto('/founderhub/settings/test-views/emails')
  await expect(page.locator('[data-test-email="order-confirmation"]')).toBeVisible({ timeout: 30_000 })
  expect(await page.locator('[data-test-email]').count()).toBeGreaterThanOrEqual(20)
  await shot(page, 'emails')

  // Leaving: the banner goes, and the hub no longer has the sample member.
  await page.locator('[data-test-view-banner] button').click()
  await expect(page).toHaveURL(/\/founderhub\/settings\/test-views/)
  await expect(page.locator('[data-test-view-banner]')).toHaveCount(0)
  const me = await page.request.get('/api/auth/me')
  const body = (await me.json().catch(() => ({}))) as { user?: { email?: string } | null }
  expect(body.user?.email ?? '').not.toContain('sample.chrgd.test')
})

test('workout mode: a set at a time, rest, how it felt, and "Not liking this?" one tap away', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await founderSessionViaApi(page)
  await page.goto('/api/portal/test-views/open?view=training-workout')
  const workout = page.locator('[data-workout]')
  await expect(workout).toBeVisible({ timeout: 30_000 })
  if ((await workout.getAttribute('data-workout-phase')) === 'warmup') await page.locator('[data-workout-warmup-done]').click()
  await expect(page.locator('[data-workout-target]')).toContainText('Set 1 of')
  await expect(page.locator('[data-workout] [data-tell-trainer-open]')).toBeVisible()
  await shot(page, 'workout-set')

  // Done: the rest ring, then the next set.
  await page.locator('[data-workout-done]').click()
  await expect(page.locator('[data-workout-rest]')).toBeVisible()
  await shot(page, 'workout-rest')
  await page.locator('[data-workout-skip]').click()
  await expect(page.locator('[data-workout-target]')).toContainText('Set 2 of')

  // Through the last set to "How did that feel?".
  for (let i = 0; i < 8; i++) {
    if (await page.locator('[data-workout-felt]').isVisible()) break
    await page.locator('[data-workout-done]').click()
    if (await page.locator('[data-workout-skip]').isVisible()) await page.locator('[data-workout-skip]').click()
  }
  await expect(page.locator('[data-workout-felt]')).toBeVisible()
  await shot(page, 'workout-felt')
  await page.locator('[data-felt="hard"]').click()
  await expect(page.locator('[data-workout-target]')).toContainText('Set 1 of')

  // Leave, and the week remembers how it felt.
  await page.locator('[data-workout-close]').click()
  await expect(workout).toHaveCount(0)
  const state = await (await page.request.get('/api/hub/training')).json()
  expect(Object.values(state.plan.felt ?? {}).flat().some((f) => (f as { felt: string }).felt === 'hard')).toBe(true)
})

test('training emails: switched off for now, with no switch offered, and the email previews still show both', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await founderSessionViaApi(page)
  await page.goto('/api/portal/test-views/open?view=training-midweek')
  await expect(page.locator('[data-change]')).toBeVisible({ timeout: 30_000 })
  // Engagement emails are off (`lib/notify/switched`): nothing offers one.
  await expect(page.locator('[data-training-emails]')).toHaveCount(0)

  await page.goto('/founderhub/settings/test-views/emails')
  await expect(page.locator('[data-test-email="training-day"]')).toBeVisible({ timeout: 30_000 })
  await expect(page.locator('[data-test-email="training-recap"]')).toBeVisible()

  // A stop link that isn't real says so, and stops nothing.
  await page.goto('/myhub/training/emails?stop=not-a-real-token-at-all-xx')
  await page.locator('[data-stop]').click()
  await expect(page.locator('[data-stop-training-emails]')).toContainText('doesn’t work any more')
})

test('video phase: a video note, the About page, the inbox and the results page’s proof', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await founderSessionViaApi(page)

  // The member's side: the trainer's note plays in place, and they said yes to sharing.
  await page.goto('/api/portal/test-views/open?view=trainer-video')
  await expect(page.locator('[data-trainer-thread]')).toBeVisible({ timeout: 30_000 })
  // The trainer's video note on the earlier question.
  await expect(page.locator('[data-trainer-thread] [data-clip]').first()).toBeVisible()
  await expect(page.locator('[data-share="yes"]')).toBeVisible()
  // Questions and form checks are closed: the way to the trainer is from the plan now.
  await expect(page.locator('[data-form-check="pick"]')).toHaveCount(0)
  await expect(page.locator('[data-trainer-composer]')).toHaveCount(0)
  await expect(page.locator('[data-trainer-how]')).toBeVisible()
  await shot(page, 'trainer-video')

  // The About page, with the sample trainer's intro.
  await page.goto('/myhub/trainer/about')
  await expect(page.locator('[data-trainer-about]')).toBeVisible({ timeout: 30_000 })
  await shot(page, 'trainer-about')

  // The founders' side: the note, the sort, and the exchange ready to feature.
  await page.goto('/founderhub/trainer?samples=1')
  await page.locator('[data-inbox-row]', { hasText: 'trainer-video@' }).locator('button').click()
  await expect(page.locator('[data-thread-clip]')).toHaveCount(1)
  await expect(page.locator('[data-answer-actions]').first()).toContainText('They said yes to sharing')
  await expect(page.locator('[data-tag-select]').first()).toBeVisible()
  await expect(page.locator('[data-video-note="pick"]')).toBeVisible()
  await shot(page, 'trainer-inbox-video')

  // The results page: workout mode drawn (and the trainer's intro, when one is uploaded).
  await page.goto('/api/portal/test-views/open?view=results-gym')
  await page.locator('[data-hub-card-more]').click({ timeout: 60_000 })
  await expect(page.locator('[data-hub-preview-trainer]')).toBeVisible({ timeout: 60_000 })
  await expect(page.locator('[data-hub-proof-workout]')).toBeVisible({ timeout: 30_000 })
  await page.locator('[data-hub-preview]').scrollIntoViewIfNeeded()
  await shot(page, 'results-proof')
})

test('programmes and goals: the lighter week, a goal, the cool-down, the progress page', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await founderSessionViaApi(page)
  await page.goto('/api/portal/test-views/open?view=training-programme')
  await expect(page.locator('[data-programme="lighter"]')).toBeVisible({ timeout: 30_000 })
  await expect(page.locator('[data-programme]')).toContainText('Week 4 of 8')
  await expect(page.locator('[data-goal="lift"] [data-milestone-done="true"]').first()).toBeVisible()
  // A missed session (any day before today): move it, and it says where from.
  const missed = page.locator('[data-missed]')
  if (await missed.count()) {
    const move = missed.locator('[data-missed-move]')
    if (await move.count()) {
      await move.click()
      await expect(page.locator('[data-session-moved]').first()).toBeVisible()
    }
  }
  await shot(page, 'training-programme')

  // A session: the ramp sets before, the cool-down after.
  await page.locator('[data-session-type="strength"] [data-open-session]').first().click()
  await expect(page.locator('[data-cooldown]')).toBeVisible()
  await page.keyboard.press('Escape')
  // The sheet's own step in the browser's history goes with it.
  await page.waitForFunction(() => !window.history.state?.chrgdBack)

  await page.goto('/myhub/training/progress')
  await expect(page.locator('[data-progress-months]')).toBeVisible({ timeout: 30_000 })
  await expect(page.locator('[data-lift-chart]').first()).toBeVisible()
  await expect(page.locator('[data-progress-bests] li').first()).toBeVisible()
  await shot(page, 'training-progress')
})

test('the hero and the gift in a test view, and the sample inbox’s exchange kept out of the real results page', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await founderSessionViaApi(page)

  // Both start off; ticking them changes this browser only.
  await page.goto('/founderhub/settings/test-views')
  const hero = page.locator('input[data-test-switch="hero"]')
  const gift = page.locator('input[data-test-switch="gift"]')
  await expect(hero).not.toBeChecked()
  await expect(gift).not.toBeChecked()
  // Each saves before it shows as ticked, so click and wait rather than `check()`.
  await hero.click()
  await expect(hero).toBeChecked()
  await expect(gift).toBeEnabled()
  await gift.click()
  await expect(gift).toBeChecked()

  // A sample results page: sample heroes and a gift pool reach the page, and the gift is under the products.
  await page.goto('/api/portal/test-views/open?view=results-gym')
  const offer = ((await (await page.request.get('/api/offer')).json()) as { offer: { heroEnabled: boolean; heroes: object; bonus: { enabled: boolean } } }).offer
  expect(offer.heroEnabled).toBe(true)
  expect(Object.keys(offer.heroes).length).toBeGreaterThan(0)
  expect(offer.bonus.enabled).toBe(true)
  await expect(page.locator('[data-fold="one"]')).toBeVisible({ timeout: 60_000 })
  await page.locator('[data-add-more]').click()
  // The gift comes once the box can keep the margin floor with it in: turn on what's off until it does.
  const offs = page.locator('[data-box-row] [role="switch"][aria-checked="false"]')
  for (let i = 0; i < 4 && (await page.locator('[data-gift]').count()) === 0 && (await offs.count()) > 0; i++) {
    await offs.first().click()
    await page.waitForTimeout(300)
  }
  await expect(page.locator('[data-gift]').first()).toBeAttached({ timeout: 30_000 })
  await shot(page, 'results-hero-gift')

  // The sample inbox: show the shared answer on the results page, in test views only.
  await page.goto('/api/portal/test-views/open?view=trainer-video')
  await page.goto('/founderhub/trainer?samples=1')
  await page.locator('[data-inbox-row]', { hasText: 'trainer-video@' }).locator('button').click()
  const actions = page.locator('[data-answer-actions]').filter({ hasText: 'They said yes to sharing' }).first()
  await actions.locator('[data-feature]').click()
  await actions.locator('[data-save-answer-action]').click()
  await expect(actions).toContainText('On the results page in test views only.')

  // The real inbox's content has no exchange; the test view's results page shows the sample one.
  const live = (await (await page.request.get('/api/portal/trainer/content')).json()) as { featured: unknown }
  expect(live.featured).toBeNull()
  await page.goto('/api/portal/test-views/open?view=results-gym')
  await page.locator('[data-hub-card-more]').click({ timeout: 60_000 })
  await expect(page.locator('[data-hub-proof-exchange]')).toBeVisible({ timeout: 60_000 })

  // Reset sample data takes it away.
  await page.request.delete('/api/portal/test-views')
  const sample = (await (await page.request.get('/api/portal/trainer/content?samples=1')).json()) as { featured: unknown }
  expect(sample.featured).toBeNull()
})

test('the newer views: setting up the hub, weekends that differ, approved plan feedback, the email test, emails off', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await founderSessionViaApi(page)

  // "Set up your hub" from the start, and left for later.
  await page.goto('/api/portal/test-views/open?view=welcome-start')
  await expect(page.locator('[data-setup]')).toHaveAttribute('data-setup-step', 'goals', { timeout: 30_000 })
  await shot(page, 'welcome-start')
  await page.goto('/api/portal/test-views/open?view=welcome-later')
  await expect(page.locator('[data-welcome-card]')).toBeVisible({ timeout: 30_000 })
  // Everyone else has set theirs up: no card.
  await page.goto('/api/portal/test-views/open?view=hub-day10')
  await expect(page.locator('[data-member-home]')).toBeVisible({ timeout: 30_000 })
  await expect(page.locator('[data-welcome-card]')).toHaveCount(0)

  // Weekends different: "Change your day" opens on the week, with the short-night note.
  await page.goto('/api/portal/test-views/open?view=day-weekends')
  const sheet = page.getByRole('dialog', { name: 'Your day' })
  await expect(sheet).toBeVisible({ timeout: 30_000 })
  await expect(sheet.locator('[data-day-fields]')).toHaveAttribute('data-day-pattern', 'weekend')
  await expect(sheet.locator('[data-week-row]')).toHaveCount(2)
  await expect(sheet.locator('[data-day-note="short-night"]')).toContainText('Sunday night')
  await shot(page, 'day-weekends')

  // Plan feedback, approved: the change and the trainer's note in their conversation.
  await page.goto('/api/portal/test-views/open?view=trainer-approved-thread')
  await expect(page.locator('[data-trainer-thread]')).toContainText(/Updated by/, { timeout: 30_000 })
  await shot(page, 'trainer-approved')

  // The email test's asked group, previewed: the stack waits for an email, and nothing is saved.
  await page.goto('/api/portal/test-views/open?view=results-email-asked')
  const gate = page.locator('[data-stack-email-gate]')
  await expect(gate).toBeVisible({ timeout: 60_000 })
  await shot(page, 'results-email-asked')
  await gate.getByRole('textbox').fill('founder-preview@e2e.test')
  await gate.locator('[data-stack-email-submit]').click()
  await expect(page.getByRole('heading', { name: REVEAL_HEADING })).toBeVisible({ timeout: 30_000 })

  // Every email still drawn, the switched-off ones marked.
  await page.goto('/founderhub/settings/test-views/emails')
  await expect(page.locator('[data-test-email="order-confirmation"]')).toBeVisible({ timeout: 30_000 })
  await expect(page.locator('[data-test-email="order-confirmation"] [data-email-off]')).toHaveCount(0)
  await expect(page.locator('[data-test-email="check-in"] [data-email-off]')).toBeVisible()
  await page.locator('[data-test-view-banner] button').click()
})

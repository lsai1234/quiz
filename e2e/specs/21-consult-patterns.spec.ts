import { expect, test, type Page } from '@playwright/test'
import { readFileSync } from 'fs'
import path from 'path'
import { founderSessionViaApi } from '../support/accounts'

/**
 * The pattern-led consult (phase 4), in a real browser: goals and about you,
 * then straight into Amp's pattern round, through the reveal,
 * and on to what they already take. axe on every round screen, colour
 * contrast included (the one rule jsdom can't run).
 *
 * Opened with `?consultVersion=patterns`, the same link a founder uses to try
 * it before switching it on in the hub.
 */

const AXE = readFileSync(path.join(process.cwd(), 'node_modules/axe-core/axe.min.js'), 'utf8')

async function audit(page: Page, where: string) {
  await page.addScriptTag({ content: AXE })
  // Let any enter animation finish, so contrast is read at rest.
  await page.waitForTimeout(700)
  const violations = await page.evaluate(async () => {
    const axe = (window as unknown as { axe: { run: (ctx: unknown, opts: unknown) => Promise<{ violations: { id: string; help: string; nodes: { target: string[] }[] }[] }> } }).axe
    const r = await axe.run(document.querySelector('.amp-consult') ?? document, { resultTypes: ['violations'] })
    return r.violations.map((v) => `${v.id}: ${v.help} — ${v.nodes.map((n) => n.target.join(' ')).slice(0, 3).join(', ')}`)
  })
  expect(violations, `axe on ${where}`).toEqual([])
}

const heading = (page: Page) => page.locator('h1')

test.describe('the pattern-led consult (phase 4)', () => {
  test.beforeEach(async ({ page }) => {
    // The consult is founders-only, at /quizv2.
    await founderSessionViaApi(page)
    await page.goto('/quizv2?consultVersion=patterns')
    await page.evaluate(() => {
      localStorage.clear()
      sessionStorage.clear()
    })
    await page.goto('/quizv2?consultVersion=patterns')
    await expect(heading(page)).toHaveText(/what are you after/i)
  })

  test('goals and about you, then straight into Amp’s questions, and on to the stack', async ({ page }) => {
    // No "1-minute version" here: the round has "See my results".
    await expect(page.getByRole('button', { name: /1-minute version/ })).toHaveCount(0)
    await page.getByRole('button', { name: /^Energy/ }).click()
    await page.getByRole('button', { name: 'Next', exact: true }).click()
    await page.getByRole('radio', { name: /^35–44/ }).click()
    await page.getByRole('radio', { name: /^Female/ }).click()
    await page.getByRole('button', { name: 'Next', exact: true }).click()

    // Straight into the round: a question, and one sign of progress.
    await expect(page.getByRole('group', { name: /^Charge/ })).toBeVisible()
    await expect(page.getByRole('progressbar')).toHaveCount(0)
    await expect(page.getByRole('radiogroup')).toBeVisible()
    await audit(page, 'the first question')

    // By keyboard: arrows move without answering; Space answers.
    const first = await heading(page).textContent()
    await page.getByRole('radiogroup').getByRole('radio').first().focus()
    await page.keyboard.press('ArrowDown')
    await expect(heading(page)).toHaveText(first ?? '')
    await page.keyboard.press('Space')
    await expect(heading(page)).not.toHaveText(first ?? '')

    let sawTurn = false
    for (let i = 0; i < 40; i++) {
      if (await page.locator('[data-reveal-match]').count()) break
      const turn = page.getByRole('button', { name: 'Work it out' })
      if (await turn.count()) {
        if (!sawTurn) await audit(page, 'the turn')
        sawTurn = true
        await turn.click()
        continue
      }
      if (i === 10) await audit(page, 'a question further in')
      await page.getByRole('radiogroup').getByRole('radio').first().click()
    }

    // Always the closest match, and the same one all the way through.
    await expect(page.getByText('Most like you')).toBeVisible()
    await expect(page.locator('[data-sure]')).toBeVisible()
    const match = (await heading(page).textContent())!.trim()
    await audit(page, 'the reveal')
    await page.getByRole('button', { name: 'Carry on' }).click()
    await expect(heading(page)).toHaveText(/supplements already/i)

    // What they take, the safety check, the review, then the read and the stack.
    await page.getByRole('button', { name: /^Nothing yet/ }).click()
    await page.getByRole('button', { name: 'Next', exact: true }).click()
    await page.getByRole('radio', { name: /None of these$/ }).click()
    await page.getByRole('checkbox', { name: /^Use my answers here/ }).click()
    await page.getByRole('button', { name: 'Continue', exact: true }).click()
    // The review: the round's own row, with what it found.
    await expect(page.locator('[data-scene="review"]')).toBeVisible()
    await expect(page.locator('[data-scene="review"]')).toContainText('Amp’s questions')
    await expect(page.locator('[data-scene="review"]')).toContainText(match)
    // Amp's round has done Pinpoint's job: no offer to pinpoint it.
    await expect(page.getByText('Want me to pinpoint it?')).toHaveCount(0)
    await audit(page, 'the review')
    const shots = process.env.ROUND_SHOTS
    if (shots) await page.screenshot({ path: path.join(shots, 'review.png'), fullPage: true })
    await page.getByRole('button', { name: 'Looks right', exact: true }).click()

    // The round was the read: once fully charged, straight to the results page, no story between.
    await expect(page.getByRole('region', { name: 'Your read' })).toHaveCount(0)
    // The results page reads back what Amp's questions found.
    await expect(page).not.toHaveURL(/\/quizv2/, { timeout: 20_000 })
    await expect(page.getByText(`Most like you: ${match}.`)).toBeVisible({ timeout: 45_000 })
    if (shots) await page.screenshot({ path: path.join(shots, 'results.png'), fullPage: true })
  })

  test('on a weight-loss jab: the safety check has it ticked, and its lines are on the results page', async ({ page }) => {
    await page.getByRole('button', { name: /^Weight loss/ }).click()
    await page.getByRole('switch', { name: /weight-loss injections or tablets/ }).click()
    await page.getByRole('button', { name: 'Next', exact: true }).click()
    await page.getByRole('radio', { name: /^35–44/ }).click()
    await page.getByRole('radio', { name: /^Female/ }).click()
    await page.getByRole('button', { name: 'Next', exact: true }).click()
    // The round, cut short as soon as it offers results.
    for (let i = 0; i < 40; i++) {
      if (await page.locator('[data-reveal-match]').count()) break
      const stop = page.getByRole('button', { name: 'See my results' })
      if (await stop.count()) {
        await stop.click()
        continue
      }
      const turn = page.getByRole('button', { name: 'Work it out' })
      if (await turn.count()) {
        await turn.click()
        continue
      }
      await page.getByRole('radiogroup').getByRole('radio').first().click()
    }
    await page.getByRole('button', { name: 'Carry on' }).click()
    await page.getByRole('button', { name: /^Nothing yet/ }).click()
    await page.getByRole('button', { name: 'Next', exact: true }).click()
    // The jab from the first screen arrives ticked once they consent.
    await page.getByRole('checkbox', { name: /^Use my answers here/ }).click()
    await expect(page.getByRole('checkbox', { name: /^Weight-loss medication/ })).toHaveAttribute('aria-checked', 'true')
    await page.getByRole('button', { name: 'Continue', exact: true }).click()
    await page.getByRole('button', { name: 'Looks right', exact: true }).click()
    // Straight to the results page: the pharmacist note, and the jab's own two lines.
    await expect(page).not.toHaveURL(/\/quizv2/, { timeout: 20_000 })
    const note = page.getByRole('note').filter({ hasText: 'Check with a pharmacist first' })
    await expect(note).toBeVisible()
    await expect(note).toContainText('Tell whoever prescribes your weight-loss medication about any supplements you start.')
    await expect(note).toContainText('If yours are tablets, take them exactly as your prescriber says, apart from supplements.')
  })

  test('the round’s screens, for review', async ({ page }) => {
    // Screenshots for a person to look at, not baselines: only when asked for.
    const out = process.env.ROUND_SHOTS
    test.skip(!out, 'Set ROUND_SHOTS to a folder to write the screenshots')
    const states = JSON.parse(readFileSync(path.join(out!, 'states.json'), 'utf8')) as Record<string, { state: { consultId: string } }>
    for (const [name, saved] of Object.entries(states)) {
      await page.evaluate(
        ([s, id]) => {
          localStorage.setItem('chrgd-consult', s)
          sessionStorage.setItem('chrgd-consult-active', id)
        },
        [JSON.stringify(saved), saved.state.consultId],
      )
      await page.goto('/quizv2')
      await expect(page.locator('[data-scene="patterns"], .amp-consult h1').first()).toBeVisible()
      await page.waitForTimeout(900)
      await page.screenshot({ path: path.join(out!, `${name}.png`), fullPage: true })
      if (name === 'reveal' || name === 'helps' || name === 'turn' || name === 'leads') await audit(page, name)
    }
  })
})

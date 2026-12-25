import { readFileSync } from 'node:fs'
import path from 'node:path'
import { test, expect, type Page } from '@playwright/test'
import { founderSessionViaApi, newCustomer } from '../support/accounts'
import { throughWelcome } from '../support/hub'
import { answerAllQuestions } from '../support/quiz'

/**
 * The member hub on its own, end to end (mock payments): a founder puts it on
 * sale; the shop shows it; a visitor makes an account on the join page and
 * joins; the quiz runs in hub mode and lands in the hub, not the results page;
 * the membership card shows the price and the next payment, and cancelling
 * keeps the hub open to the end of the month paid. Set HUB_PLAN_SHOTS to keep
 * screenshots.
 */
test.setTimeout(240_000)

const AXE = readFileSync(path.join(process.cwd(), 'node_modules/axe-core/axe.min.js'), 'utf8')
const SHOTS = process.env.HUB_PLAN_SHOTS

async function audit(page: Page, where: string, scope: string) {
  await page.addScriptTag({ content: AXE })
  await page.waitForTimeout(400)
  const violations = await page.evaluate(async (sel) => {
    const axe = (window as unknown as { axe: { run: (ctx: unknown, opts: unknown) => Promise<{ violations: { id: string; help: string; nodes: { target: string[] }[] }[] }> } }).axe
    const root = document.querySelector(sel) ?? document
    const r = await axe.run(root, { resultTypes: ['violations'] })
    return r.violations.map((v) => `${v.id}: ${v.help} — ${v.nodes.map((n) => n.target.join(' ')).slice(0, 3).join(', ')}`)
  }, scope)
  expect(violations, `axe on ${where}`).toEqual([])
}

async function shot(page: Page, name: string) {
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `${name}.png`), fullPage: true })
}

test.afterAll(async ({ browser }) => {
  const page = await browser.newPage()
  await founderSessionViaApi(page)
  await page.request.post('/api/portal/member-hub', { data: { hubPrice: { standalone: false } } })
  await page.request.post('/api/portal/offer', { data: { services: { training: false } } })
  await page.close()
})

test('the hub on its own: shop, join, quiz, hub, cancel', async ({ page, browser }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const founder = await browser.newPage()
  await founderSessionViaApi(founder)
  // On sale needs something in it: the training plan.
  expect((await founder.request.post('/api/portal/offer', { data: { services: { training: true } } })).status()).toBe(200)
  expect((await founder.request.post('/api/portal/member-hub', { data: { hubPrice: { monthly: 10, standalone: true } } })).status()).toBe(200)
  await founder.close()

  // The shop's front says what it is, that any order brings it, and shows what's in it.
  await page.goto('/shop')
  const card = page.locator('[data-shop-hub]')
  await expect(card.getByRole('heading')).toHaveText(/Buy anything\. Get 90\sdays of the hub free\./)
  await expect(card).toContainText('One-off or monthly, every order counts. £10 a month without an order.')
  await expect(card.getByRole('tab', { name: 'Take' })).toHaveAttribute('aria-selected', 'true')
  await expect(card.getByRole('tabpanel').getByRole('listitem')).toHaveCount(3)
  await expect(card.getByRole('tab', { name: 'Train' })).toBeVisible()
  await card.getByRole('tab', { name: 'Take' }).focus()
  await page.keyboard.press('ArrowRight')
  await expect(card.getByRole('tab', { name: 'Train' })).toBeFocused()
  await expect(card.getByRole('tabpanel')).toContainText('45 min')
  await audit(page, 'the shop’s hub tile', '[data-shop-hub]')
  await card.getByRole('link', { name: 'See what you get' }).click()

  // The page: free with any order first, the shop as the main way on, then £10 on its own.
  await expect(page).toHaveURL(/\/shop\/hub$/)
  const join = page.locator('[data-hub-join]')
  await expect(join.locator('[data-hub-free]')).toContainText(/90\sdays free with any order/)
  await expect(join.getByRole('link', { name: 'Shop supplements' }).first()).toHaveAttribute('href', '/shop')
  await expect(join.getByRole('heading', { level: 2 })).toHaveText([/90\sdays free/, 'A day in the hub', 'Any order charges it up', 'What you get', /Order anything/, /£10\sa\smonth on its own/, 'Quick answers', 'Have a go'])
  await expect(join.locator('[data-hub-join-not]')).toContainText('Reminders')
  await expect(join.locator('[data-hub-day-with]')).toHaveText('Comes with an order')
  const foot = page.locator('[data-hub-bar]')
  await expect(foot).toContainText('Free for 90 days with any order')
  await expect(foot.getByRole('link', { name: 'Shop' })).toHaveAttribute('href', '/shop')
  // The plan builder is the real one: a week lands, and its sessions can be used.
  const builder = page.locator('[data-hub-builder]')
  await expect(builder.getByRole('tab')).toHaveCount(4)
  await builder.getByRole('group', { name: 'Days a week' }).getByRole('button', { name: '3' }).click()
  await expect(builder.getByRole('tab')).toHaveCount(3)
  await builder.getByRole('tab').nth(1).click()
  await expect(builder.getByRole('tabpanel')).toContainText('Wednesday')
  const first = builder.getByRole('listitem').first()
  const was = await first.locator('b').innerText()
  await first.getByRole('button', { name: /^Set 2 of/ }).click()
  await expect(builder.getByRole('img', { name: /^2 of/ })).toBeVisible()
  await first.getByRole('button', { name: /^Swap/ }).click()
  await expect(first.locator('b')).not.toHaveText(was)
  // The day, to drag through.
  await page.getByRole('slider', { name: 'Time of day' }).fill(String(22 * 60))
  await expect(page.locator('[data-hub-arc]')).toContainText('Magnesium')
  // With a finger or a mouse: across the bar, and by taking hold of the light on the arc.
  const drag = async (box: { x: number; y: number; width: number; height: number }, from: number, to: number, y = 0.5) => {
    await page.mouse.move(box.x + box.width * from, box.y + box.height * y)
    await page.mouse.down()
    await page.mouse.move(box.x + box.width * to, box.y + box.height * y, { steps: 6 })
    await page.mouse.up()
  }
  const time = page.getByRole('slider', { name: 'Time of day' })
  const bar = page.locator('[data-hub-arc] .sf-hp-drag')
  await bar.scrollIntoViewIfNeeded()
  await drag((await bar.boundingBox())!, 0.88, 0.02)
  await expect(time).toHaveValue(String(6 * 60))
  await drag((await page.locator('.sf-hp-sky').boundingBox())!, 0.05, 0.98, 0.6)
  await expect(time).toHaveValue(String(24 * 60))
  await audit(page, 'join page', '[data-hub-join]')
  await shot(page, 'join-signed-out')

  // The account and payment form opens from its button, by keyboard too.
  await expect(page.locator('[data-hub-join-account]')).toHaveCount(0)
  await page.locator('[data-hub-join-open]').focus()
  await page.keyboard.press('Enter')
  await audit(page, 'join form', '#join')
  const who = newCustomer('hubplan')
  const account = page.locator('[data-hub-join-account]')
  await account.getByLabel('First name').fill('Sam')
  await account.getByLabel('Email').fill(who.email)
  await account.getByLabel('Password').fill(who.password)
  await account.getByRole('button', { name: 'Create account' }).click()
  const cta = page.locator('[data-hub-join-cta]')
  await expect(cta).toHaveText(/Join for £10 a month/)
  await shot(page, 'join-signed-in')
  await cta.click()

  // Mock payments: joined at once, and into the quiz in hub mode.
  await expect(page).toHaveURL(/\?then=hub/)
  await expect(page.locator('[data-hub-setup-banner]')).toBeVisible()
  await answerAllQuestions(page)
  await page.getByRole('button', { name: 'Build my stack' }).click()

  // The hub, not the results page.
  await expect(page).toHaveURL(/\/myhub/, { timeout: 30_000 })
  await expect(page.locator('[data-hub-welcome]')).toContainText('Your hub is open')
  await throughWelcome(page)
  await page.goto('/myhub/you')
  const membership = page.locator('[data-membership]')
  await expect(membership).toHaveAttribute('data-membership-status', 'active')
  await expect(membership.locator('[data-membership-line]')).toContainText('£10 a month · next payment')
  await expect(page.locator('[data-hub-pass]')).toContainText('Hub member')
  await audit(page, 'hub with membership', '[data-membership]')
  await shot(page, 'hub-membership')

  // Cancelling: open to the end of the month paid, nothing more taken, and it can be kept.
  await membership.locator('[data-membership-cancel]').click()
  await page.locator('[data-membership-confirm]').click()
  await expect(membership).toHaveAttribute('data-membership-status', 'cancelling')
  await expect(membership.locator('[data-membership-line]')).toContainText('stays open until')
  await shot(page, 'hub-cancelled')
  await membership.locator('[data-membership-resume]').click()
  await expect(membership).toHaveAttribute('data-membership-status', 'active')

  // The page now sends them to their hub, not the shop, and the form says they're a member.
  await page.goto('/shop/hub')
  await expect(page.locator('[data-hub-join]').getByRole('link', { name: 'Open my hub' }).first()).toHaveAttribute('href', '/myhub')
  await expect(page.locator('[data-hub-join]').getByRole('link', { name: 'Shop supplements' })).toHaveCount(0)
  await expect(page.locator('[data-hub-bar]').getByRole('link', { name: 'Open my hub' })).toBeVisible()
  await page.goto('/shop/hub#join')
  await page.reload()
  await expect(page.locator('[data-hub-join]')).toContainText('You’re already a member.')
})

test('the basket says the hub comes with it, and charges nothing for it', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  let sent = ''
  await page.route('**/api/cart', (route) => {
    sent = route.request().postData() ?? ''
    return route.fulfill({ status: 500, json: { error: 'stopped by the test' } })
  })
  await page.goto('/shop')
  await page.locator('.sf-pcard button[aria-label*="Add"]').first().click()
  await page.getByRole('button', { name: /basket/i }).first().click()
  const drawer = page.getByRole('dialog', { name: 'Your basket' })
  const hub = drawer.locator('[data-basket-hub]')
  await expect(hub).toContainText('Member hub, 90 days')
  await expect(hub).toContainText('It ends by itself, so there’s nothing to cancel.')
  await expect(hub).toContainText('Free')
  // One product in the basket, at its own price, and the total is that price.
  await expect(drawer.locator('.sf-drawer-line')).toHaveCount(1)
  await expect(drawer.locator('.sf-drawer-total .sf-num')).toHaveText(await drawer.locator('.sf-drawer-line .sf-price').innerText())
  await audit(page, 'the basket’s hub line', '[data-basket-hub]')
  await drawer.getByRole('button', { name: 'Checkout' }).click()
  await expect.poll(() => sent).not.toBe('')
  expect(sent.toLowerCase()).not.toContain('hub')

  await drawer.getByRole('button', { name: 'Every month' }).click()
  await expect(hub).not.toContainText('Member hub, 90 days')
  await expect(hub).toContainText('Free while your plan runs, and for 90 days after.')
  await hub.getByRole('link', { name: 'What’s the hub?' }).click()
  await expect(page).toHaveURL(/\/shop\/hub$/)
  await expect(drawer).toHaveCount(0)
})

import { test, expect } from '@playwright/test'
import { founderSessionViaApi, signUpViaApi } from '../support/accounts'
import { openShop } from '../support/shop'
import { sellBundle } from '../support/bundles'

/**
 * Visual regression — the pass that catches what words cannot describe.
 *
 * `09-formatting.spec.ts` asserts things about the rendered page that can be
 * stated: no mojibake, no raw id, no clipped text, no glyph at the wrong size.
 * This one covers everything left over — spacing that drifted, a card that lost
 * its padding, a specular band that stopped lining up with the text — by
 * comparing the pixels against a committed baseline.
 *
 * ## Running it
 *
 * Baselines live in `e2e/snapshots/` and are **platform-specific**: font
 * rasterisation differs between machines, so a baseline taken on a Mac will not
 * match one taken in CI. They are committed for the Linux/Chromium the container
 * runs, and `npm run e2e:update-snapshots` re-takes them. A first run on a new
 * platform writes its own and passes — check the images before committing.
 *
 * ## What is deliberately not screenshotted
 *
 * Anything showing today's date or an order reference. The receipt, the order
 * pages and the delivery calendar all move on their own, and a suite that goes
 * red every morning is a suite people turn off. Those screens are covered by
 * the formatting pass and their journeys instead.
 */

/** Freeze everything that moves, so a diff means a change rather than a frame. */
const STILL = {
  animations: 'disabled' as const,
  caret: 'hide' as const,
  /* The lit ground drifts three blooms on long cycles and lays film grain over
     the top; `animations: disabled` parks them at their first frame, which is
     deterministic. The tolerance below covers font antialiasing only. */
  maxDiffPixelRatio: 0.02,
}

async function settle(page: import('@playwright/test').Page) {
  await page.waitForLoadState('networkidle').catch(() => {})
  await page.waitForTimeout(700)
}

test.describe('the storefront', () => {
  test('the quiz hero', async ({ page }) => {
    await page.goto('/quiz')
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await settle(page)
    await expect(page).toHaveScreenshot('quiz-hero.png', STILL)
  })

  test('a goal screen', async ({ page }) => {
    await page.goto('/quiz?goal=muscle')
    await expect(page.getByTestId('goal-start')).toBeVisible()
    await settle(page)
    await expect(page).toHaveScreenshot('quiz-goal-landing.png', STILL)
  })

  test('the first question', async ({ page }) => {
    // From a goal: the goal is answered, so this is the first question after it.
    await page.goto('/quiz?goal=muscle&start=quiz')
    await expect(page.getByRole('heading', { name: 'What’s your week like?' })).toBeVisible({ timeout: 30_000 })
    await settle(page)
    await expect(page).toHaveScreenshot('quiz-first-question.png', STILL)
  })

  test('the shop', async ({ page }) => {
    // The quiz banner plays its examples on timers, which `animations: disabled`
    // can't park. Under reduced motion it rests on the quiz's first question.
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await openShop(page)
    await settle(page)
    // The shelves are long; the fold is what everyone sees.
    await expect(page).toHaveScreenshot('shop.png', STILL)
  })

  test('a bundle landing page', async ({ page }) => {
    // A seeded package ships with no stack, so it has to be put on sale before
    // there is a page to photograph — see `support/bundles`.
    await sellBundle(page, 'leg-day-loading')
    await page.goto('/bundles/leg-day-loading')
    await expect(page.getByText('Leg Day Loading').first()).toBeVisible()
    await settle(page)
    await expect(page).toHaveScreenshot('bundle-leg-day.png', STILL)
  })
})

test.describe('the gates', () => {
  for (const [name, path] of [
    ['my-hub', '/myhub'],
    ['founders-hub', '/founderhub'],
    ['partners-hub', '/partner'],
  ] as const) {
    test(`the ${name} sign-in`, async ({ page }) => {
      await page.goto(path)
      await expect(page.getByRole('button', { name: /Sign in/ }).first()).toBeVisible()
      await settle(page)
      await expect(page).toHaveScreenshot(`gate-${name}.png`, STILL)
    })
  }
})

test.describe('the design system', () => {
  /**
   * The styleguide is the one page whose whole job is to show what the
   * primitives look like, so it is the highest-value screenshot in the suite:
   * a regression in `Button`, `Field`, `Badge` or `Modal` shows up here before
   * it shows up on thirty screens that use them.
   */
  test('the styleguide', async ({ page }) => {
    await page.goto('/styleguide')
    await expect(page.getByRole('heading', { name: 'Primitives' })).toBeVisible()
    await settle(page)
    await expect(page).toHaveScreenshot('styleguide.png', { ...STILL, fullPage: true })
  })
})

test.describe('the hubs', () => {
  test.skip(({ viewport }) => (viewport?.width ?? 0) < 1000, 'the Founders Hub is a desktop surface')

  test('the founders hub shell', async ({ page }) => {
    await founderSessionViaApi(page)
    await page.goto('/founderhub/settings')
    await expect(page.getByRole('heading', { name: 'Settings', level: 1 })).toBeVisible()
    await settle(page)
    /* The settings index rather than the dashboard: the dashboard is all live
       figures and would change with every order any other spec raises. This one
       is a fixed list, and it exercises the shell, the card surface, the icon
       set and the grouped-list layout in one frame. */
    await expect(page).toHaveScreenshot('founderhub-settings.png', STILL)
  })

  test('a settings detail screen', async ({ page }) => {
    await founderSessionViaApi(page)
    await page.goto('/founderhub/settings/supplier')
    await expect(page.getByRole('heading', { name: 'Supplier', level: 1 })).toBeVisible()
    await settle(page)
    // Two option groups and a back link — the shape every detail page shares.
    await expect(page).toHaveScreenshot('founderhub-settings-supplier.png', STILL)
  })
})

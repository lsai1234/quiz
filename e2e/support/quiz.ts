import { expect, type Page } from '@playwright/test'

/**
 * Driving the Quick quiz: seven short screens on one route, with no URL of
 * their own, so a spec that needs a finished box walks the whole thing.
 *
 * Answers are chosen by the label a visitor reads. A goal's link
 * (`?goal=…&start=quiz`) opens after the goals, with that goal in.
 */

/** The name typed on "About you", asserted later on the box and in the hub. */
export const QUIZ_NAME = 'Alex'

export type Track = 'performance' | 'wellbeing'

const NEXT = '[data-quick-next]'

/** Into the quiz from a goal, and wait for its first question. */
export async function startQuiz(page: Page, track: Track = 'performance'): Promise<void> {
  await page.goto(`/quiz?goal=${track === 'performance' ? 'muscle' : 'sleep'}&start=quiz`)
  await expect(page.locator('[data-quick-step]')).toBeVisible({ timeout: 30_000 })
}

/** Which screen is up (`week`, `avoid`, …), or null once the questions are done. */
export async function currentStep(page: Page): Promise<string | null> {
  const step = page.locator('[data-quick-step]')
  return (await step.count()) ? step.getAttribute('data-quick-step') : null
}

/** One answer, by its label: a tick, a choice or a button. Server-rendered, so press until it takes. */
async function pick(page: Page, name: string): Promise<void> {
  const step = page.locator('[data-quick-step]')
  const option = step.getByRole('button', { name, exact: true }).or(step.getByRole('radio', { name, exact: true })).first()
  const taken = async () => (await option.getAttribute('aria-pressed')) === 'true' || (await option.getAttribute('aria-checked')) === 'true'
  await expect
    .poll(
      async () => {
        if (await taken()) return true
        await option.click({ timeout: 5_000 }).catch(() => {})
        return taken()
      },
      { timeout: 30_000, intervals: [250, 500, 1000] },
    )
    .toBe(true)
}

/** Answer the screen that's up, without moving on. */
export async function answerScreen(page: Page): Promise<void> {
  switch (await currentStep(page)) {
    case 'goals':
      return pick(page, 'Build muscle')
    case 'follow-up':
      return pick(page, 'Getting to sleep')
    case 'week':
      await pick(page, 'Gym')
      return pick(page, '4 days a week')
    case 'avoid':
      await pick(page, 'Nothing')
      return pick(page, 'A mix')
    case 'supps':
      return pick(page, 'Nothing yet')
    case 'personal':
      await pick(page, '18 to 24')
      return page.locator('[data-quick-name]').fill(QUIZ_NAME)
    case 'safety':
      return pick(page, 'None of these')
  }
}

/** Answer the screen that's up and go on. False on the last one, left answered with "See my box" ready. */
export async function answerStep(page: Page): Promise<boolean> {
  const step = await currentStep(page)
  if (!step) return false
  await answerScreen(page)
  if (step === 'safety') return false
  await page.locator(NEXT).click()
  await expect.poll(() => currentStep(page), { timeout: 10_000 }).not.toBe(step)
  return true
}

/** Every question answered, "See my box" ready to press. Bounded, so a stuck quiz fails its spec. */
export async function answerAllQuestions(page: Page): Promise<void> {
  await expect(page.locator('[data-quick-step]')).toBeVisible({ timeout: 30_000 })
  for (let step = 0; step < 10; step++) {
    if (!(await answerStep(page))) return
  }
  throw new Error('the quiz never reached its last screen')
}

export async function seeMyBox(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'See my box' }).click()
}

/** The results page's heading: "Alex’s box", or "Your box" without a name. */
export const REVEAL_HEADING = /(\S+[’']s|your) box$/i

/** The full journey: every question, then the finished box. */
export async function completeQuiz(page: Page, track: Track = 'performance'): Promise<void> {
  await startQuiz(page, track)
  await answerAllQuestions(page)
  await seeMyBox(page)
  await expect(page.getByRole('heading', { name: REVEAL_HEADING })).toBeVisible({ timeout: 45_000 })
}

/* ─── The finished stack: choosing a plan and buying it ────────────────────── */

/** One-off or monthly, on the pair above the button. */
export async function choosePlan(page: Page, plan: 'oneoff' | 'subscription'): Promise<void> {
  const control = page.locator('[data-box]').getByRole('radio', { name: plan === 'oneoff' ? /Just this once/ : /Keep me stocked/ })
  await control.scrollIntoViewIfNeeded()
  await control.click()
}

/** The box opens on a starting box; this switches on everything behind "Add something else" too. */
export async function fillBox(page: Page): Promise<void> {
  const more = page.locator('[data-add-more]')
  if ((await more.getAttribute('aria-expanded')) !== 'true') await more.click()
  const off = page.locator('[data-box] [data-box-row][data-on="false"]')
  // By product, and only what's on offer now: the list tops itself up as things are added.
  const ids = await off.evaluateAll((rows) => rows.map((r) => r.getAttribute('data-box-row')))
  for (const id of ids) {
    const row = page.locator(`[data-box] [data-box-row="${id}"]`).first()
    await row.getByRole('switch').click()
    await expect(row).toHaveAttribute('data-on', 'true')
  }
}

/** Open one of the page's folded rows. */
export async function openFold(page: Page, id: string) {
  const fold = page.locator(`[data-fold="${id}"]`)
  await fold.getByRole('button').first().click()
  return fold
}

/** Press the one button that pays. */
export async function checkoutFromStack(page: Page): Promise<void> {
  const cta = page.locator('[data-box-cta]')
  await cta.scrollIntoViewIfNeeded()
  await cta.click()
}

/**
 * The full new-member journey: quiz → subscribe → account → the hub.
 *
 * Worth having as a helper because a brand-new subscription is a *different*
 * screen from the demo one every other hub spec sees. The demo plan is seeded
 * two months in, so its lines read "Tell us how it's going"; a plan created
 * moments ago is in its first week, and its lines read
 * "Building long-term health · wk 0 of 6" — a status pill three times longer,
 * and the one that used to be sliced in half by the card's edge.
 */
export async function subscribeFromQuiz(
  page: Page,
  who: { email: string; password: string },
): Promise<void> {
  await completeQuiz(page)
  // The whole box, not the starting one: a plan with every kind of line in it
  // (and over the subscription minimum, which a two-product box can be under).
  await fillBox(page)
  await choosePlan(page, 'subscription')
  await checkoutFromStack(page)

  // Signed out, the subscription path opens the account gate inline.
  const submit = page.getByRole('button', { name: /Continue to payment/ })
  await expect(submit).toBeVisible({ timeout: 30_000 })
  await page.getByLabel('First name').last().fill('Sam')
  await page.locator('input[type="email"]:visible').first().fill(who.email)

  // Consent is captured on the way through the gate.
  const boxes = page.locator('input[type="checkbox"]:visible')
  for (let i = 0; i < (await boxes.count()); i++) await boxes.nth(i).check().catch(() => {})

  await submit.click()
  await expect(page.getByText(/You’re subscribed|You're subscribed/)).toBeVisible({ timeout: 45_000 })
}

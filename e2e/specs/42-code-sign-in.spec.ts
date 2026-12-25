import { test, expect, type Page } from '@playwright/test'
import { inspect, report } from '../support/inspect'

/**
 * Getting into the hub without a password: a code to the inbox. E2E sends no
 * real email, so the code's own endpoint is stood in for here; what sends and
 * checks it is covered by `lib/auth/__tests__`.
 */
async function codesOn(page: Page) {
  const asked: Record<string, unknown>[] = []
  await page.route('**/api/auth/me', (r) =>
    r.fulfill({ json: { user: null, providers: [], canResetPassword: true, needsPassword: false } }),
  )
  await page.route('**/api/auth/code**', async (r) => {
    if (r.request().method() === 'GET') return r.fulfill({ json: { to: 's•••@e2e.test' } })
    const body = r.request().postDataJSON() as Record<string, unknown>
    asked.push(body)
    if (!body.code) return r.fulfill({ json: { sent: true } })
    return r.fulfill({ status: 400, json: { error: 'Code not accepted', reason: 'wrong' } })
  })
  return asked
}

test.describe('signing in with a code', () => {
  test('from an order: one button, then the code, with the address kept hidden', async ({ page }) => {
    const asked = await codesOn(page)
    await page.goto('/myhub?order=e2e-order')
    await expect(page.getByText('s•••@e2e.test')).toBeVisible({ timeout: 20_000 })
    await expect(page.getByLabel('Password')).toHaveCount(0)
    await page.locator('[data-code-sign-in="send"] button').click()

    const box = page.getByLabel('6-digit code')
    await expect(box).toBeFocused()
    expect(asked).toEqual([{ order: 'e2e-order' }])
    await box.fill('12ab3456')
    await expect(box).toHaveValue('123456')
    const findings = await inspect(page)
    expect(report('code sign-in', findings), report('code sign-in', findings)).toBe('')

    // A code that isn't right says so, and leaves them able to try again.
    await page.keyboard.press('Enter')
    await expect(page.locator('[data-code-sign-in]').getByRole('alert')).toBeVisible()
    expect(asked.at(-1)).toEqual({ order: 'e2e-order', code: '123456' })
    await expect(box).toBeEnabled()
  })

  test('from the sign-in page, for an address they type', async ({ page }) => {
    const asked = await codesOn(page)
    await page.goto('/myhub')
    await page.getByRole('button', { name: 'Email me a code instead' }).click()
    await page.getByLabel('Email address').fill('code@e2e.test')
    await page.getByRole('button', { name: 'Email me a code', exact: true }).click()
    await expect(page.getByLabel('6-digit code')).toBeFocused()
    expect(asked).toEqual([{ email: 'code@e2e.test' }])
  })
})

import { test, expect, type Page } from '@playwright/test'
import { addProductToBasket, openBasket, openShop } from '../support/shop'
import { founderSessionViaApi, newCustomer, signUpViaApi } from '../support/accounts'
import { storedPlan } from '../support/hub'

/** A founder's cost-price code in the shop: once or every month, at cost, and used once. */
async function costCode(page: Page): Promise<string> {
  await founderSessionViaApi(page)
  const res = await page.request.post('/api/portal/founder-codes', { data: { action: 'generate', kind: 'cost', note: 'e2e' } })
  expect(res.ok()).toBe(true)
  const { codes } = (await res.json()) as { codes: { code: string; kind: string; state: string }[] }
  return codes.find((c) => c.kind === 'cost' && c.state === 'live')!.code
}

test('a cost-price code carries from once to every month, and the plan is stored at cost', async ({ page }) => {
  const code = await costCode(page)
  await signUpViaApi(page, newCustomer('cost-plan'))
  await openShop(page)
  await addProductToBasket(page, 'Whey Protein')
  await openBasket(page)
  const drawer = page.getByRole('dialog', { name: 'Your basket' })
  await drawer.getByRole('button', { name: 'Got a discount code?' }).click()
  await drawer.getByPlaceholder('Discount code').fill(code)
  await drawer.getByRole('button', { name: 'Apply' }).click()
  await expect(drawer.getByText('Delivery at cost', { exact: true })).toBeVisible()

  await drawer.getByRole('button', { name: 'Every month' }).click()
  await expect(drawer.getByText(new RegExp(code))).toBeVisible()
  await expect(drawer.locator('[data-plan-saving]')).toContainText('Cost price every month')
  await expect(drawer.getByText('Delivery at cost, every month')).toBeVisible()
  await expect(drawer.getByText(/Subscribe and save/)).toHaveCount(0)

  await drawer.getByRole('button', { name: /Start monthly plan/ }).click()
  const terms = page.getByRole('dialog', { name: 'Confirm the subscription terms' })
  await expect(terms).toBeVisible({ timeout: 15_000 })
  await terms.getByRole('checkbox').check()
  await terms.getByRole('button', { name: 'Continue to payment' }).click()
  await expect(drawer.getByText('Your monthly plan is set up.')).toBeVisible({ timeout: 30_000 })

  const plan = (await storedPlan(page)) as unknown as { subscriptionDiscountRate: number; costPrice: { code: string; delivery: number } }
  expect(plan.subscriptionDiscountRate).toBe(0)
  expect(plan.costPrice.code).toBe(code)
  expect(plan.costPrice.delivery).toBeGreaterThan(0)
})

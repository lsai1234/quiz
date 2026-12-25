import { act, render, screen } from '@testing-library/react'
import { ShareAfterOrder } from '@/components/share-card/ShareAfterOrder'
import { saveShareForOrder } from '@/lib/share-card/after-order'
import type { ShareCardPayload } from '@/lib/share-card/types'

jest.mock('@/lib/analytics/events', () => ({ track: jest.fn() }))

/** The share card is offered on the page after the order, for the box they ordered. */
const payload = { stackName: 'My box', products: [{ title: 'Whey Protein' }], goals: [] } as unknown as ShareCardPayload

beforeEach(() => {
  sessionStorage.clear()
  global.fetch = jest.fn().mockResolvedValue({ ok: true, json: async () => ({ state: 'off' }) }) as unknown as typeof fetch
})

it('offers nothing for an order that didn’t come from a quiz here', async () => {
  const { container } = render(<ShareAfterOrder />)
  await act(async () => {})
  expect(container).toBeEmptyDOMElement()
})

it('offers the card for the box they ordered', async () => {
  saveShareForOrder(payload)
  render(<ShareAfterOrder />)
  expect(await screen.findByRole('button', { name: /share your/i })).toBeInTheDocument()
})

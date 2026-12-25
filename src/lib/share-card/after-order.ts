import type { ShareCardPayload } from './types'

/**
 * The share card, offered on the page after the order rather than beside the
 * decision. The box as it was ordered is kept in this tab when they go to
 * checkout, and read once they're back. It holds product names only: the
 * payload never carries their name (`buildSharePayload`).
 */
const KEY = 'chrgd-ordered-box'

export function saveShareForOrder(payload: ShareCardPayload): void {
  try {
    window.sessionStorage.setItem(KEY, JSON.stringify(payload))
  } catch {
    /* No storage: the page after the order has no card to offer. */
  }
}

export function shareForOrder(): ShareCardPayload | null {
  try {
    const raw = window.sessionStorage.getItem(KEY)
    return raw ? (JSON.parse(raw) as ShareCardPayload) : null
  } catch {
    return null
  }
}

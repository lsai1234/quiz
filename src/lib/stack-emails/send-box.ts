import type { CatalogueProduct } from '@/lib/catalogue/types'
import { shortNameOf } from '@/lib/catalogue/short-name'
import { appBaseUrl } from '@/lib/notify'
import { emailShell, SHELL_STYLE as S } from '@/lib/notify/brand'
import { escapeHtml } from '@/lib/notify/receipt-email'
import type { RenderedEmail } from '@/lib/notify/types'
import { formatGBP } from '@/lib/stack-blueprint/pricing'

/**
 * "Email me this box": the products that were on, sent once because they asked.
 * Names, today's prices and a link to each in the shop; no answers, and nothing
 * about their health.
 */
export const BOX_EMAIL_COPY = {
  subject: 'Your box from getCHRGD',
  heading: 'Your box',
  intro: 'You asked us to send you this. Here’s what was in it.',
  prices: 'Prices are today’s, for one pack of each, before any saving or delivery.',
  cta: 'Open the shop',
  footnote: 'We’ve sent this once because you asked for it.',
} as const

/** How many of these one address can be sent in a day: the form takes any address. */
export const BOXES_A_DAY = 3

type BoxProduct = Pick<CatalogueProduct, 'id' | 'handle' | 'title' | 'shortName' | 'basePrice' | 'variants'>

export function boxEmail(products: readonly BoxProduct[], base: string): RenderedEmail {
  const rows = products.map((p) => ({
    name: shortNameOf(p),
    price: formatGBP((p.variants.find((v) => v.available) ?? p.variants[0])?.price ?? p.basePrice),
    url: `${base}/product/${encodeURIComponent(p.handle)}`,
  }))
  const cell = `padding:12px 0;border-bottom:1px solid ${S.hairline};font-family:${S.sans};font-size:15px;color:${S.text}`
  return {
    subject: BOX_EMAIL_COPY.subject,
    ...emailShell({
      preheader: rows.map((r) => r.name).join(', '),
      heading: BOX_EMAIL_COPY.heading,
      intro: BOX_EMAIL_COPY.intro,
      paragraphs: [],
      blocks: [
        {
          html: `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${rows
            .map((r) => `<tr><td style="${cell}"><a href="${escapeHtml(r.url)}" style="color:${S.accentInk}">${escapeHtml(r.name)}</a></td><td align="right" style="${cell}">${r.price}</td></tr>`)
            .join('')}</table><p style="margin:12px 0 0;font-family:${S.sans};font-size:13px;color:${S.soft}">${BOX_EMAIL_COPY.prices}</p>`,
          text: `${rows.map((r) => `${r.name}, ${r.price}: ${r.url}`).join('\n')}\n\n${BOX_EMAIL_COPY.prices}`,
        },
      ],
      cta: { label: BOX_EMAIL_COPY.cta, url: `${base}/shop` },
      footnote: BOX_EMAIL_COPY.footnote,
      links: { base, optOutUrl: null },
      marketing: null,
    }),
  }
}

/** Send it. True only when it really went: the page says "Sent" on nothing less. */
export async function sendBox(email: string, productIds: readonly string[]): Promise<boolean> {
  try {
    const { getPublicCatalogue } = await import('@/lib/catalogue/resolve')
    const { products } = await getPublicCatalogue()
    const picked = [...new Set(productIds)].flatMap((id) => products.find((p) => p.id === id) ?? []).slice(0, 12)
    if (picked.length === 0) return false
    const { queueNotification, listNotifications, sendNotificationNow } = await import('@/lib/notify/outbox')
    const { canSendFromHub } = await import('@/lib/notify')
    if (!canSendFromHub()) return false
    const day = Date.now() - 86_400_000
    const lately = (await listNotifications({ template: 'box-by-email', email, limit: BOXES_A_DAY })).filter((n) => Date.parse(n.createdAt) > day)
    if (lately.length >= BOXES_A_DAY) return false
    const queued = await queueNotification({ userId: null, email, template: 'box-by-email', rendered: boxEmail(picked, appBaseUrl()) })
    if (queued.status === 'sent') return true
    return (await sendNotificationNow(queued.id))?.status === 'sent'
  } catch (err) {
    console.error('[stack-email] box email failed:', err)
    return false
  }
}

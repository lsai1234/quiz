/**
 * Switched off for now and not sent (the gate no longer promises it). The
 * copy of their stack, sent when someone gave their email at the gate:
 * the product names, and a link back to their stack. Product names only, no
 * reasons or claims, and nothing to sell them on top.
 */

import { emailShell } from '@/lib/notify/brand'
import type { RenderedEmail } from '@/lib/notify/types'
import { STACK_EMAIL_COPY } from './copy'

const escape = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

export function stackCopyEmail(products: readonly string[], links: { stack: string; base: string }): RenderedEmail {
  const c = STACK_EMAIL_COPY
  const list = products.slice(0, 12)
  const shell = emailShell({
    preheader: c.emailPreheader,
    heading: c.emailHeading,
    intro: c.emailIntro,
    paragraphs: [],
    blocks: list.length
      ? [
          {
            html: `<ul style="margin:0;padding-left:20px">${list.map((p) => `<li style="margin:4px 0">${escape(p)}</li>`).join('')}</ul>`,
            text: list.map((p) => `- ${p}`).join('\n'),
          },
        ]
      : [],
    cta: { label: c.emailCta, url: links.stack },
    footnote: c.emailLinkNote,
    links: { base: links.base, optOutUrl: null },
    marketing: null,
  })
  return { subject: c.emailSubject, ...shell }
}

'use client'

import { useEffect, useState } from 'react'
import { checkDiscountCode } from './PartnerCodeBox'

/**
 * `?code=JAN15` on any link: say it's applied, with what it takes off.
 *
 * `proxy.ts` banks the code beside a partner's referral, and the basket's code
 * box applies it from there, so this only tells them. An invalid code says
 * nothing at all (it is dropped at checkout the same way). Shown once, at the
 * top (the bottom is where every page's main button sits), and gone after a
 * few seconds or a tap; no animation under reduced motion.
 */
export function CodeLinkNotice() {
  const [text, setText] = useState<string | null>(null)

  useEffect(() => {
    const raw = new URLSearchParams(window.location.search).get('code')
    if (!raw || !/^[A-Za-z0-9-]{2,32}$/.test(raw)) return
    let live = true
    void checkDiscountCode({ code: raw, subtotal: 0, channel: 'quiz' }).then((r) => {
      if (!live || !r.ok) return
      const a = r.applied
      const amount = a.founderKind ? a.founderLabel : a.discountPct > 0 ? `${Math.round(a.discountPct * 100)}% off` : null
      setText(`Code ${a.code} applied${amount ? ` · ${amount}` : ''}`)
    })
    return () => {
      live = false
    }
  }, [])

  useEffect(() => {
    if (!text) return
    const t = setTimeout(() => setText(null), 7000)
    return () => clearTimeout(t)
  }, [text])

  if (!text) return null
  return (
    <div className="fixed inset-x-0 z-[60] flex justify-center px-4 pointer-events-none" style={{ top: 'calc(env(safe-area-inset-top, 0px) + 64px)' }}>
      <button
        type="button"
        onClick={() => setText(null)}
        role="status"
        aria-live="polite"
        data-code-applied
        className="pointer-events-auto inline-flex items-center gap-2 rounded-full px-4 py-2 text-[13px] font-semibold text-[#0A0A0A] bg-[#00D4FF] shadow-lg motion-safe:animate-[fade-in_0.3s_ease_both] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
      >
        <svg width="14" height="14" viewBox="0 0 20 20" fill="none" aria-hidden="true">
          <path d="M5 10.5L8.5 14L15 7" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        {text}
        <span className="sr-only">. Tap to close.</span>
      </button>
    </div>
  )
}

'use client'

import { useEffect, useState } from 'react'
import { shareForOrder } from '@/lib/share-card/after-order'
import type { ShareCardPayload } from '@/lib/share-card/types'
import { GiveawayEntry } from './GiveawayEntry'
import { ShareSheet } from './ShareSheet'
import { ShareStackButton } from './ShareStackButton'

/**
 * The share card, and the giveaway while one is open, on the page after the
 * order. Nothing for an order that didn't come from a quiz in this tab.
 */
export function ShareAfterOrder() {
  const [payload, setPayload] = useState<ShareCardPayload | null>(null)
  const [open, setOpen] = useState(false)
  useEffect(() => setPayload(shareForOrder()), [])
  if (!payload) return null
  return (
    <div className="mt-6 text-left" data-share-after-order>
      {/* The tile and the ticket carry their own gutters; this page has its own. */}
      <div className="-mx-5 [&>div]:mt-0">
        <ShareStackButton payload={payload} onOpen={() => setOpen(true)} giveawayElsewhere />
      </div>
      <GiveawayEntry payload={payload} onShare={() => setOpen(true)} />
      {open && <ShareSheet payload={payload} onClose={() => setOpen(false)} />}
    </div>
  )
}

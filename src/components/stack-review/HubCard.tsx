'use client'

import { useId, useState } from 'react'
import { Icon } from '@/components/ui/Icon'
import { HUB_PREVIEW_COPY as C } from '@/lib/deals/copy'
import { HubPreview, type HubPreviewInput } from './HubPreview'
import { YOU_PALETTE as P } from './you-palette'

/**
 * The member hub, under the button: a membership card saying it's free with
 * the box, for how long, and what's in it in one sentence. "See inside your
 * hub" opens the hub drawn as it is, with its conditions and terms.
 */
const DISPLAY = 'var(--font-display)'

export function HubCard({ input }: { input: HubPreviewInput }) {
  const [open, setOpen] = useState(false)
  const insideId = useId()
  const hasPreview = Boolean(input.trainer || input.training || input.deals)

  return (
    <div>
      <section
        aria-label={C.cardTitle}
        className="relative mt-6 overflow-hidden rounded-[28px] p-5 lg:p-6"
        style={{
          background: [
            'radial-gradient(90% 70% at 100% 0%, rgba(0,212,255,0.28), rgba(0,212,255,0) 60%)',
            'radial-gradient(70% 60% at 0% 100%, rgba(0,168,212,0.18), rgba(0,168,212,0) 60%)',
            P.night,
          ].join(', '),
          boxShadow: '0 28px 56px -28px rgba(10,15,20,0.85), inset 0 1px 0 rgba(255,255,255,0.1)',
        }}
        data-hub-card
      >
        {/* A fine grid, as on a card's face. */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-[0.07]"
          style={{ backgroundImage: 'linear-gradient(rgba(255,255,255,0.6) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.6) 1px, transparent 1px)', backgroundSize: '22px 22px' }}
        />
        <div className="relative flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.16em]" style={{ color: P.accent, fontFamily: DISPLAY }}>
              <span aria-hidden className="inline-flex h-5 w-5 items-center justify-center rounded-md" style={{ background: P.accent, color: P.night }}>
                <Icon name="bolt" size={12} />
              </span>
              {C.cardEyebrow}
            </p>
            <h3 className="mt-2.5 text-[28px] font-black leading-[1.02] tracking-tight lg:text-[34px]" style={{ color: P.nightInk, fontFamily: DISPLAY }}>
              {C.cardTitle}
            </h3>
          </div>
          <span
            className="flex-shrink-0 rounded-2xl px-3 py-2 text-center"
            style={{ background: 'rgba(0,212,255,0.12)', border: '1px solid rgba(0,212,255,0.45)', boxShadow: '0 0 20px rgba(0,212,255,0.25)' }}
          >
            <span className="block text-[22px] font-black leading-none" style={{ color: P.nightInk, fontFamily: DISPLAY }}>
              90
            </span>
            <span className="mt-0.5 block text-[10px] font-bold uppercase tracking-[0.14em]" style={{ color: P.accent, fontFamily: DISPLAY }}>
              {C.cardDays.replace(/^90 /, '')}
            </span>
          </span>
        </div>
        <p className="relative mt-2 max-w-xl text-[14px] leading-snug" style={{ color: P.nightInk2 }}>
          {C.cardLine(input.training, input.trainer?.checksPlans ? input.trainer.name : null)}
        </p>
        {hasPreview && (
          <button
            type="button"
            aria-expanded={open}
            aria-controls={insideId}
            onClick={() => setOpen((o) => !o)}
            className="relative mt-2 inline-flex min-h-[44px] items-center gap-1.5 text-[13px] font-bold underline-offset-4 hover:underline"
            style={{ color: P.accent, fontFamily: DISPLAY }}
            data-hub-card-more
          >
            {C.cardMore}
            <span aria-hidden className="inline-flex" style={{ transform: open ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s' }}>
              <Icon name="chevron-down" size={14} />
            </span>
          </button>
        )}
      </section>
      <div id={insideId}>{open && <HubPreview input={input} />}</div>
    </div>
  )
}

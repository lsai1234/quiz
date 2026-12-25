'use client'

import Link from 'next/link'
import { useId, useState, type ReactNode } from 'react'
import type { CatalogueProduct, CatalogueVariant } from '@/lib/catalogue/types'
import { shortNameOf } from '@/lib/catalogue/short-name'
import { BOX_COPY } from '@/lib/offer/box-copy'
import { FREE_GIFT_TERMS_PATH, OFFER_COPY } from '@/lib/offer/copy'
import type { Ladder } from '@/lib/offer/ladder'
import { PLAN_COPY } from '@/lib/offer/plan-copy'
import { formatGBP } from '@/lib/stack-blueprint/pricing'
import type { PlanType } from '@/lib/store'
import { ProductTile } from './ProductTile'
import { HubCard } from './HubCard'
import type { HubPreviewInput } from './HubPreview'
import { Icon } from '@/components/ui/Icon'
import { YOU_PALETTE as P } from './you-palette'

/**
 * The box: what's in it, how they want it, and one button that pays.
 *
 * Only the products that are on are listed, each with one reason, its flavour,
 * how long it lasts, its price and a switch. The rest are behind "Add
 * something else". The plan is a pair, or a line saying why there's no monthly
 * option: never one that can't be chosen. Everything else opens from the
 * folded rows (`folds`). The dark bar's "Continue" comes to the plan
 * (`PLAN_ANCHOR`), so nobody pays before seeing their flavour and the monthly
 * price.
 */

export interface BoxRow {
  id: string
  product: CatalogueProduct
  /** Why it's here: a claims-aware reason, or their own answer; null for none. */
  reason: string | null
  on: boolean
  price: number
  /** "About a month", when it's known. */
  lasts?: string | null
  /** The flavours that are a straight swap, in stock first. One or none: no picker. */
  flavours?: readonly { id: string; label: string; available: boolean }[]
  flavourId?: string | null
}

/** Flavours to choose between: named ones only, in stock first, each name once. */
export function flavourChoices(variants: readonly CatalogueVariant[]): { id: string; label: string; available: boolean }[] {
  const seen = new Set<string>()
  return [...variants]
    .filter((v) => v.flavour)
    .sort((a, b) => Number(b.available) - Number(a.available))
    .filter((v) => (seen.has(v.flavour!) ? false : (seen.add(v.flavour!), true)))
    .map((v) => ({ id: v.id, label: v.flavour!, available: v.available }))
}

const DISPLAY = 'var(--font-display)'
const EASE = 'cubic-bezier(0.2, 0.8, 0.2, 1)'
/** Where "Continue" goes: the choice of one-off or monthly. */
export const PLAN_ANCHOR = 'scene-plan'

export function BoxBuilder({
  rows,
  extras,
  onToggle,
  onAdd,
  onOpen,
  onFlavour,
  isSub,
  canSubscribe,
  onPlanChange,
  monthlyPct,
  sameMonth = null,
  noMonthly = null,
  oneOff,
  monthly,
  free = false,
  ladder,
  gift = null,
  hub = null,
  onCheckout,
  busy,
  messages = [],
  onCtaRef,
  delivery = null,
  code = null,
  folds,
}: {
  /** What's on, and anything they've just switched off, so it's easy to put back. */
  rows: readonly BoxRow[]
  /** What else there is: picks that started off, then products they could add. */
  extras: readonly BoxRow[]
  onToggle: (id: string) => void
  onAdd: (product: CatalogueProduct) => void
  onOpen: (id: string) => void
  onFlavour: (id: string, variantId: string) => void
  isSub: boolean
  canSubscribe: boolean
  onPlanChange: (plan: PlanType) => void
  monthlyPct: number
  /** What the same month would cost bought one-off, when that's more. */
  sameMonth?: number | null
  /** Why there's no monthly option, when there isn't one. */
  noMonthly?: string | null
  oneOff: number
  monthly: number
  /** Nothing to pay (a founder's free code). */
  free?: boolean
  ladder: Ladder
  /** The free gift this box comes with, or could: never without its conditions. */
  gift?: { title: string; has: boolean; conditions: string } | null
  /** What the hub card and its preview need; null for none. */
  hub?: HubPreviewInput | null
  onCheckout: () => void
  busy: boolean
  /** What the checkout said when it stopped, shown under the button. */
  messages?: readonly string[]
  /** The button, so the dark bar can step aside while it is on screen. */
  onCtaRef?: (el: HTMLButtonElement | null) => void
  /** Delivery on top of the button's price (£, 0 for free); null to say nothing (a free order). */
  delivery?: number | null
  /** The discount code box, under the button. */
  code?: ReactNode
  folds: ReactNode
}) {
  const planId = useId()
  const [adding, setAdding] = useState(false)
  const addId = useId()
  const onCount = rows.filter((r) => r.on).length
  const { next } = ladder
  const saving = !isSub ? ladder.rungs.find((r) => r.kind === 'bundle' && r.reached) : undefined
  const addLine = next ? OFFER_COPY.ladderNext(next.toGo, next.label) : saving ? BOX_COPY.saving(saving.label) : null

  return (
    <section aria-label={BOX_COPY.heading} data-box className="relative mt-5 flex flex-col lg:grid lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start lg:gap-8">
      {/* On a phone one column, in reading order (each part's `order`). On a wide
          screen the choice and the button stay in view on the right. */}
      <div className="contents lg:block">
        <div style={{ order: 1 }}>
          <ul className="space-y-2.5" aria-label={BOX_COPY.heading}>
            {rows.map((r) => (
              <Row key={r.id} row={r} onOpen={() => onOpen(r.id)} onSwitch={() => onToggle(r.id)} onFlavour={(v) => onFlavour(r.id, v)} />
            ))}
          </ul>

          {gift?.has && (
            <p className="mt-2.5 rounded-[20px] px-4 py-3 text-[13px] leading-snug" style={{ background: P.page, color: P.ink2 }} data-gift data-bonus-note>
              <span className="font-semibold" style={{ color: P.ink }}>
                {OFFER_COPY.receiptFree(gift.title)}
              </span>{' '}
              <GiftConditions text={gift.conditions} />
            </p>
          )}

          {(extras.length > 0 || addLine) && (
            <div className="mt-2.5 rounded-[20px]" style={{ background: P.page, border: `1px solid ${P.hairline}` }} data-ladder={next ? next.kind : 'all'}>
              <button
                type="button"
                aria-expanded={adding}
                aria-controls={addId}
                disabled={extras.length === 0}
                onClick={() => setAdding((a) => !a)}
                className="flex min-h-[64px] w-full items-center gap-3 px-3 py-3 text-left"
                data-add-more
              >
                <span aria-hidden className="inline-flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full" style={{ background: P.card, color: P.accentInk, border: `1px solid ${P.hairline}` }}>
                  <Icon name="plus" size={16} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-semibold" style={{ color: P.ink, fontFamily: DISPLAY }}>
                    {BOX_COPY.addMore}
                  </span>
                  {addLine && (
                    <span className="mt-0.5 block text-[13px] leading-snug" style={{ color: P.ink2 }} aria-live="polite" data-add-line>
                      {addLine}
                    </span>
                  )}
                </span>
                {extras.length > 0 && (
                  <span aria-hidden className="inline-flex pr-1" style={{ color: P.ink3, transform: adding ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s' }}>
                    <Icon name="chevron-down" size={16} />
                  </span>
                )}
              </button>
              {next?.kind === 'gift' && gift && (
                <p className="px-4 pb-3 text-[12px] leading-snug" style={{ color: P.ink3 }} data-bonus-note>
                  <GiftConditions text={gift.conditions} />
                </p>
              )}
              <ul id={addId} hidden={!adding} className="space-y-2.5 px-2.5 pb-2.5" aria-label={BOX_COPY.addMore}>
                {adding && extras.map((r) => <Row key={r.id} row={r} onOpen={null} onSwitch={() => onAdd(r.product)} onFlavour={null} />)}
              </ul>
            </div>
          )}
        </div>
        <div style={{ order: 3 }}>
          {hub && onCount > 0 && <HubCard input={hub} />}
          {folds}
        </div>
      </div>

      <div className="contents lg:sticky lg:top-6 lg:block">
        <div style={{ order: 2 }}>
          <div id={PLAN_ANCHOR} tabIndex={-1} className="scroll-mt-6 pt-7 outline-none lg:pt-0">
            <p id={planId} className="text-[11px] font-bold uppercase tracking-[0.14em]" style={{ color: P.ink3, fontFamily: DISPLAY }}>
              {PLAN_COPY.heading}
            </p>
            {canSubscribe ? (
              <>
                <div
                  role="radiogroup"
                  aria-labelledby={planId}
                  className="mt-3 grid grid-cols-2 gap-1 rounded-[20px] p-1"
                  style={{ background: P.page, border: `1px solid ${P.hairline}` }}
                >
                  <PlanOption on={!isSub} label={PLAN_COPY.once} sub={formatGBP(oneOff)} note={BOX_COPY.onceSub} onClick={() => onPlanChange('oneoff')} />
                  <PlanOption
                    on={isSub}
                    label={PLAN_COPY.monthly}
                    sub={`${formatGBP(monthly)} ${PLAN_COPY.aMonth}`}
                    note={BOX_COPY.monthlySub}
                    badge={monthlyPct > 0 ? BOX_COPY.monthlyBadge(monthlyPct) : null}
                    onClick={() => onPlanChange('subscription')}
                  />
                </div>
                <p className="mt-2 text-[13px] leading-snug" style={{ color: P.ink2 }} data-plan-line>
                  {isSub ? [BOX_COPY.noMinimum, sameMonth !== null ? BOX_COPY.sameMonth(sameMonth) : null].filter(Boolean).join(' ') : PLAN_COPY.onceLine}
                </p>
              </>
            ) : (
              <p className="mt-2 text-[13.5px] leading-snug" style={{ color: P.ink2 }} data-plan-line>
                {PLAN_COPY.onceLine}
                {noMonthly && onCount > 0 && (
                  <span className="mt-1 block" data-no-monthly>
                    {noMonthly}
                  </span>
                )}
              </p>
            )}
          </div>

          {/* The one button that pays, with the price they pay. */}
          <button
            ref={onCtaRef}
            type="button"
            onClick={onCheckout}
            disabled={busy || onCount === 0}
            data-box-cta
            className="group relative mt-5 flex w-full items-center justify-center gap-2 overflow-hidden rounded-[20px] py-4 text-[16.5px] font-bold transition-transform active:scale-[0.98] disabled:opacity-50"
            style={{
              background: `linear-gradient(180deg, ${P.accentBright}, ${P.accent} 52%, ${P.accentDeep})`,
              color: P.ink,
              fontFamily: DISPLAY,
              boxShadow: '0 16px 32px -14px rgba(0,180,220,0.95), inset 0 1px 0 rgba(255,255,255,0.55)',
            }}
          >
            <span key={busy ? 'going' : isSub ? monthly : oneOff} className="relative inline-block" style={{ animation: 'box-pop 0.35s ease-out' }}>
            {busy ? BOX_COPY.going : free ? BOX_COPY.ctaFree : isSub ? BOX_COPY.ctaMonthly(monthly) : BOX_COPY.ctaOnce(oneOff)}
            </span>
            {!busy && (
              <svg
                aria-hidden
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.6"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="relative transition-transform group-hover:translate-x-0.5"
              >
                <path d="M5 12h14M13 6l6 6-6 6" />
              </svg>
            )}
            {/* A sheen that crosses the button once it is there to press. */}
            <span aria-hidden className="box-cta-sheen pointer-events-none absolute inset-y-0 -left-1/3 w-1/3" />
          </button>
          {delivery !== null && onCount > 0 && (
            <p className="mt-2.5 text-center text-[12.5px] font-semibold" style={{ color: P.ink2 }} data-box-delivery>
              {BOX_COPY.delivery(delivery)}
            </p>
          )}
          {messages.length > 0 && (
            <div role="alert" className="mt-2 space-y-1" data-box-error>
              {messages.map((m) => (
                <p key={m} className="text-[13px] leading-snug" style={{ color: P.danger }}>
                  {m}
                </p>
              ))}
            </div>
          )}
          {onCount === 0 && (
            <p className="mt-2 text-center text-[13px]" style={{ color: P.ink2 }}>
              {BOX_COPY.empty}
            </p>
          )}
          {code}
        </div>
      </div>
      <style>
        {'@keyframes box-pop{0%{transform:scale(0.96);opacity:.6}100%{transform:scale(1);opacity:1}}' +
          '@keyframes box-sheen{0%{transform:translateX(0) skewX(-18deg)}100%{transform:translateX(420%) skewX(-18deg)}}' +
          '.box-cta-sheen{background:linear-gradient(90deg,transparent,rgba(255,255,255,0.55),transparent);animation:box-sheen 1.1s ease-out 1.2s 1 both}' +
          '@media (prefers-reduced-motion: reduce){.box-cta-sheen{display:none}}'}
      </style>
    </section>
  )
}

function GiftConditions({ text }: { text: string }) {
  return (
    <>
      {text}{' '}
      <Link href={FREE_GIFT_TERMS_PATH} className="font-semibold underline underline-offset-2" style={{ color: P.ink2 }}>
        {OFFER_COPY.terms}
      </Link>
    </>
  )
}

/** One product: tap it for its details, switch it out or back in. */
function Row({ row: r, onOpen, onSwitch, onFlavour }: { row: BoxRow; onOpen: (() => void) | null; onSwitch: () => void; onFlavour: ((variantId: string) => void) | null }) {
  const short = shortNameOf(r.product)
  const words = (
    <>
      <span className="block text-[15.5px] font-semibold leading-snug tracking-[-0.01em]" style={{ color: P.ink, fontFamily: DISPLAY }} data-box-name>
        {short}
      </span>
      {r.reason && (
        <span className="mt-0.5 block text-[13px] leading-snug" style={{ color: P.ink2 }} data-box-reason>
          {r.reason}
        </span>
      )}
    </>
  )
  // Off: the picture fades, never the words, so they keep their contrast.
  const picture = (
    <span aria-hidden className="block" style={{ opacity: r.on ? 1 : 0.5, filter: r.on ? 'none' : 'grayscale(0.7)', transition: `opacity 0.25s ${EASE}, filter 0.25s ${EASE}` }}>
      <ProductTile imageUrl={r.product.imageUrl} formats={r.product.formats} title={r.product.title} size={onOpen ? 50 : 44} />
    </span>
  )
  const picker = onFlavour && r.on && r.flavours && r.flavours.length > 1
  return (
    <li
      data-box-row={r.product.id}
      data-on={r.on}
      className="flex items-center gap-2.5 rounded-[20px] p-3"
      style={{
        background: r.on || !onOpen ? P.card : P.page,
        boxShadow: r.on ? '0 0 0 1.5px rgba(0,212,255,0.6), 0 14px 28px -20px rgba(0,140,180,0.7)' : `inset 0 0 0 1px ${P.hairline}`,
        transition: `background-color 0.25s ${EASE}, box-shadow 0.25s ${EASE}`,
      }}
    >
      {onOpen ? (
        <button type="button" tabIndex={-1} aria-hidden onClick={onOpen} className="flex-shrink-0">
          {picture}
        </button>
      ) : (
        <span className="flex-shrink-0">{picture}</span>
      )}
      <div className="min-w-0 flex-1">
        {onOpen ? (
          <button type="button" onClick={onOpen} className="block w-full text-left" aria-label={`${r.product.title}: ${BOX_COPY.details}`}>
            {words}
          </button>
        ) : (
          words
        )}
        {picker && (
          <span className="relative mt-1.5 inline-flex max-w-full items-center">
            <select
              aria-label={BOX_COPY.flavour(short)}
              value={r.flavourId ?? ''}
              onChange={(e) => onFlavour(e.target.value)}
              className="min-h-[36px] max-w-full cursor-pointer appearance-none truncate rounded-full py-1 pl-3 pr-8 text-[13px] font-semibold"
              style={{ background: P.page, color: P.ink, border: `1px solid ${P.hairline}` }}
              data-box-flavour
            >
              {r.flavours!.map((f) => (
                <option key={f.id} value={f.id} disabled={!f.available}>
                  {f.available ? f.label : `${f.label} (${BOX_COPY.soldOut})`}
                </option>
              ))}
            </select>
            <span aria-hidden className="pointer-events-none absolute right-3 inline-flex" style={{ color: P.ink3 }}>
              <Icon name="chevron-down" size={13} />
            </span>
          </span>
        )}
        <span className="mt-1 block text-[12px]" style={{ color: P.ink3 }}>
          {r.lasts ? `${r.lasts} · ` : ''}
          <span className="font-bold tabular-nums" style={{ color: P.ink }} data-box-price>
            {formatGBP(r.price)}
          </span>
        </span>
      </div>
      <Switch on={r.on} label={BOX_COPY.switchLabel(r.product.title)} onToggle={onSwitch} />
    </li>
  )
}

function Switch({ on, label, onToggle }: { on: boolean; label: string; onToggle: () => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={onToggle}
      className="relative flex-shrink-0 rounded-full"
      style={{ width: 48, height: 28, background: on ? P.accent : '#D4D4D8', transition: `background-color 0.25s ${EASE}` }}
    >
      <span
        aria-hidden
        className="absolute rounded-full"
        style={{
          top: 3,
          left: 3,
          width: 22,
          height: 22,
          background: P.card,
          boxShadow: '0 1px 3px rgba(0,0,0,0.25)',
          transform: on ? 'translateX(20px)' : 'none',
          transition: `transform 0.25s ${EASE}`,
        }}
      />
    </button>
  )
}

function PlanOption({
  on,
  label,
  sub,
  note,
  badge = null,
  onClick,
}: {
  on: boolean
  label: string
  sub: string
  note: string
  badge?: string | null
  onClick: () => void
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={on}
      onClick={onClick}
      className="relative flex flex-col items-center gap-0.5 rounded-2xl px-2 py-3 transition-colors"
      style={{
        background: on ? P.card : 'transparent',
        boxShadow: on ? '0 0 0 1.5px rgba(0,212,255,0.6), 0 6px 16px -8px rgba(10,10,10,0.25)' : 'none',
        transition: `background-color 0.25s ${EASE}, box-shadow 0.25s ${EASE}`,
      }}
    >
      <span className="text-[14px] font-bold" style={{ color: P.ink, fontFamily: DISPLAY }}>
        {label}
      </span>
      <span className="text-[12.5px] tabular-nums" style={{ color: P.ink2 }}>
        {sub}
      </span>
      <span className="text-[12px]" style={{ color: P.ink3 }}>
        {note}
      </span>
      {badge && (
        <span
          className="absolute -top-2.5 right-2 rounded-full px-2 py-0.5 text-[10.5px] font-black"
          style={{ background: P.ink, color: P.card, fontFamily: DISPLAY, boxShadow: '0 4px 10px -4px rgba(10,10,10,0.5)' }}
        >
          {badge}
        </span>
      )}
    </button>
  )
}

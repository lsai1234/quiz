'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { buttonClasses } from '@/components/storefront'
import { Icon } from '@/components/ui/Icon'
import { useOfferSettings } from '@/hooks/useOfferSettings'
import { track } from '@/lib/analytics/events'
import { HUB_PLAN_COPY as P } from '@/lib/hub-plan/copy'
import { BANNER_WEEKS, HUB_SHOW_COPY as C, clock, showcaseDay, type DealExample } from '@/lib/hub-plan/showcase'
import { hubOnSale } from '@/lib/offer/settings'
import { TEMPLATE_COPY, WEEKDAY_SHORT } from '@/lib/training/copy'

/**
 * The member hub on the shop's front: what it is, that any order brings it,
 * and three tabs of what's in it. Train and Save are there only while they're
 * switched on in the Founders Hub, and the price on its own only while the hub
 * is sold on its own. Nothing moves by itself.
 *
 * Save's prices are today's (`/api/shop/hub-prices`). Until they arrive, or
 * with none to show, it says what a member price is instead.
 */
type Tab = 'take' | 'train' | 'save'
interface Row {
  lead: string | null
  what: string
  end: string | null
}

const gbp = (n: number) => `£${n.toFixed(2)}`

export function ShopHubCard() {
  const { settings } = useOfferSettings()
  const { training, deals } = settings.services
  const [tab, setTab] = useState<Tab>('take')
  const [examples, setExamples] = useState<DealExample[]>([])
  const buttons = useRef<Partial<Record<Tab, HTMLButtonElement | null>>>({})

  useEffect(() => {
    if (!deals) return
    let live = true
    fetch('/api/shop/hub-prices')
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { examples?: DealExample[] } | null) => { if (live && d?.examples) setExamples(d.examples) })
      .catch(() => {})
    return () => { live = false }
  }, [deals])

  const tabs: { id: Tab; label: string }[] = [
    { id: 'take', label: C.tabTake },
    ...(training ? [{ id: 'train' as const, label: C.tabTrain }] : []),
    ...(deals ? [{ id: 'save' as const, label: C.tabSave }] : []),
  ]
  const at = tabs.some((t) => t.id === tab) ? tab : 'take'

  const rows: Record<Tab, Row[]> = {
    take: showcaseDay(false).slice(0, 3).map((i) => ({ lead: clock(i.at), what: i.what, end: null })),
    train: BANNER_WEEKS[3].map((s) => ({ lead: WEEKDAY_SHORT[s.day], what: TEMPLATE_COPY[s.template], end: C.minutes(s.minutes) })),
    save: C.saveNoPrices.map((what) => ({ lead: null, what, end: null })),
  }

  const pick = (id: Tab) => {
    if (id !== at) track('shop_hub_preview', { what: id })
    setTab(id)
  }
  const onKey = (e: React.KeyboardEvent) => {
    const i = tabs.findIndex((t) => t.id === at)
    const to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key]
    if (to === undefined) return
    e.preventDefault()
    const next = tabs[(to + tabs.length) % tabs.length].id
    pick(next)
    buttons.current[next]?.focus()
  }

  return (
    <section className="sf-hb" aria-labelledby="shop-hub-title" data-shop-hub>
      <div className="sf-hb-in">
        <div className="sf-hb-words">
          <p className="sf-hb-eyebrow">{C.tileLabel}</p>
          <h2 id="shop-hub-title" className="sf-title">{C.tileTitle}</h2>
          <p className="sf-hb-lede">{C.explain(training, deals)}</p>
        </div>

        <div className="sf-hb-stage">
          <div role="tablist" aria-label={C.tabs} className="sf-hb-views" onKeyDown={onKey}>
            {tabs.map((t) => (
              <button
                key={t.id}
                ref={(el) => { buttons.current[t.id] = el }}
                type="button"
                role="tab"
                id={`hub-tab-${t.id}`}
                aria-selected={t.id === at}
                aria-controls="hub-tabpanel"
                tabIndex={t.id === at ? 0 : -1}
                onClick={() => pick(t.id)}
              >
                {t.label}
              </button>
            ))}
          </div>
          <div role="tabpanel" id="hub-tabpanel" aria-labelledby={`hub-tab-${at}`} tabIndex={0} className="sf-hb-panel">
            <ul className="sf-hb-rows" key={at}>
              {at === 'save' && examples.length > 0
                ? examples.map((e) => (
                    <li key={e.id}>
                      <b>{e.name}</b>
                      <span className="sr-only">{C.wasNow(gbp(e.shop), gbp(e.member))}</span>
                      <span aria-hidden className="sf-hb-prices sf-tnum">
                        <span>{C.shopPrice} {gbp(e.shop)}</span>
                        <span>{C.memberPrice} <b>{gbp(e.member)}</b></span>
                      </span>
                    </li>
                  ))
                : rows[at].map((r) => (
                    <li key={`${r.lead}${r.what}`}>
                      {r.lead && <span className="sf-hb-lead sf-tnum">{r.lead}</span>}
                      <b>{r.what}</b>
                      {r.end && <span className="sf-hb-end sf-tnum">{r.end}</span>}
                    </li>
                  ))}
            </ul>
          </div>
        </div>

        <div className="sf-hb-act">
          <Link href="/shop/hub" className={`${buttonClasses('primary', 'md')} sf-hb-cta`} onClick={() => track('shop_hub_open')}>
            {C.tileCta}
            <Icon name="arrow-right" size={16} />
          </Link>
          <p className="sf-hb-small">
            {C.tileSmall}
            {hubOnSale(settings) && ` ${C.tileOwn(P.amount(settings.hubPrice.monthly))}`}
          </p>
        </div>
      </div>
    </section>
  )
}

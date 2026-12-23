'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { buttonClasses } from '@/components/storefront'
import { Icon } from '@/components/ui/Icon'
import { DayScene, TrainerScene, WeekScene } from '@/components/shop/hub/scenes'
import { useOfferSettings } from '@/hooks/useOfferSettings'
import { useReducedMotion } from '@/hooks/useReducedMotion'
import { track } from '@/lib/analytics/events'
import { HUB_PLAN_COPY as P } from '@/lib/hub-plan/copy'
import { HUB_SHOW_COPY as C, hubViews, showcaseDay, type DayCount, type HubView } from '@/lib/hub-plan/showcase'
import { hubOnSale, type OfferSettings } from '@/lib/offer/settings'

/**
 * The member hub on the shop's front, working: a week that builds itself, a
 * day that ticks off and a trainer to ask, each one there to be played with.
 * Only while the hub is on sale on its own (Founders Hub → Member hub), and
 * each scene only while its feature is on.
 *
 * It plays once, the first time it's properly on screen, then rests on the
 * week. Touching a scene hands it over: the preview stops and stays where they
 * put it. The button stops it or plays it again. Under reduced motion it
 * doesn't play, and each scene opens finished.
 */
export function ShopHubCard() {
  const { settings } = useOfferSettings()
  if (!hubOnSale(settings)) return null
  return <HubBanner settings={settings} />
}

/** Beats in a scene, and how long each lasts. */
const BEATS = 6
const BEAT_MS = 1000

function HubBanner({ settings }: { settings: OfferSettings }) {
  const reduced = useReducedMotion()
  const views = hubViews(settings)
  const items = showcaseDay(settings.services.training)
  const name = settings.trainer.name
  const rootRef = useRef<HTMLElement>(null)
  const [at, setAt] = useState(0)
  const [beat, setBeat] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [played, setPlayed] = useState(false)
  // What they've set themselves; until then the preview's own beat decides.
  const [days, setDays] = useState<DayCount | null>(null)
  const [ticked, setTicked] = useState<number[] | null>(null)
  const [ask, setAsk] = useState<number | null>(null)

  const view: HubView = views[at] ?? views[0]

  const play = () => {
    setDays(null)
    setTicked(null)
    setAsk(null)
    setAt(0)
    setBeat(0)
    setPlaying(true)
  }
  const autoplay = useRef(play)
  autoplay.current = play

  useEffect(() => {
    if (!playing) return
    const t = setTimeout(() => {
      if (beat + 1 < BEATS) setBeat(beat + 1)
      else if (at + 1 < views.length) {
        setAt(at + 1)
        setBeat(0)
      } else {
        setPlaying(false)
        setPlayed(true)
        setAt(0)
      }
    }, BEAT_MS)
    return () => clearTimeout(t)
  }, [playing, beat, at, views.length])

  // Once, the first time it's on screen; stopped when it leaves or the tab does.
  const seen = useRef(false)
  useEffect(() => {
    const el = rootRef.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) setPlaying(false)
      else if (!seen.current && !reduced && !document.hidden) {
        seen.current = true
        autoplay.current()
      }
    }, { threshold: 0.6 })
    io.observe(el)
    const hidden = () => { if (document.hidden) setPlaying(false) }
    document.addEventListener('visibilitychange', hidden)
    return () => {
      io.disconnect()
      document.removeEventListener('visibilitychange', hidden)
    }
  }, [reduced])

  const take = (what: string) => {
    if (playing || !seen.current) track('shop_hub_preview', { what })
    seen.current = true
    setPlaying(false)
  }

  const autoDays = playing && view === 'plan' ? ([3, 4, 5] as const)[Math.min(2, Math.floor(beat / 2))] : 4
  const autoTicked = playing && view === 'day' ? items.slice(0, beat).map((i) => i.at) : items.slice(0, 1).map((i) => i.at)
  const autoAsk = playing && view === 'trainer' ? Math.min(1, Math.floor(beat / 3)) : 0

  const word: Record<HubView, string> = { plan: C.wordPlan, day: C.wordDay, trainer: C.wordTrainer(name) }
  const tab: Record<HubView, string> = { plan: C.viewPlan, day: C.viewDay, trainer: C.viewTrainer(name) }

  return (
    <section ref={rootRef} className="sf-hb" aria-labelledby="shop-hub-title" data-shop-hub data-view={view}>
      <div className="sf-hb-in">
        <p className="sf-hb-eyebrow">{P.shopEyebrow}</p>
        <h2 id="shop-hub-title" className="sf-qb-title sf-hb-title">
          {C.bannerTitle}{' '}
          <span className="sf-qb-swap" aria-hidden>
            {views.map((v) => (
              <span key={`${v}-${playing}`} className={`sf-qb-w ${v === view ? (playing ? 'is-on run' : 'is-on is-static') : ''}`} style={{ ['--qb-hold' as string]: `${BEATS * BEAT_MS}ms` }}>
                {word[v]}
              </span>
            ))}
          </span>
          <span className="sr-only">{views.map((v) => word[v]).join(' ')}</span>
        </h2>
        <p className="sf-hb-lede">{settings.services.deals ? C.bannerLede : C.bannerLedeNoDeals}</p>

        <div className="sf-hb-stage">
          <div className="sf-hb-tabs">
            <div role="group" aria-label={P.includesTitle} className="sf-hb-views">
              {views.map((v, i) => (
                <button key={v} type="button" aria-pressed={v === view} onClick={() => { take(v); setAt(i) }}>
                  {tab[v]}
                </button>
              ))}
            </div>
            {!reduced && (
              <button type="button" className="sf-qb-ctl" onClick={() => (playing ? setPlaying(false) : play())} aria-label={playing ? C.stop : C.play}>
                <Icon name={playing ? 'pause' : played ? 'refresh' : 'play'} size={14} />
              </button>
            )}
          </div>
          <div className="sf-hb-scene" key={view}>
            {view === 'plan' && <WeekScene days={days ?? autoDays} onDays={(d) => { take('days'); setDays(d) }} />}
            {view === 'day' && (
              <DayScene
                items={items}
                ticked={ticked ?? autoTicked}
                onTick={(t) => {
                  take('tick')
                  const now = ticked ?? autoTicked
                  setTicked(now.includes(t) ? now.filter((x) => x !== t) : [...now, t])
                }}
              />
            )}
            {view === 'trainer' && <TrainerScene trainer={settings.trainer} ask={ask ?? autoAsk} onAsk={(i) => { take('ask'); setAsk(i) }} reduced={reduced} />}
          </div>
        </div>

        <div className="sf-hb-act">
          <Link href="/shop/hub" className={`${buttonClasses('primary', 'md')} sf-hb-cta`} onClick={() => track('shop_hub_open')}>
            {P.shopCta}
            <Icon name="arrow-right" size={16} />
          </Link>
          <p className="sf-hb-price">
            <b className="sf-tnum">{P.shopPrice(settings.hubPrice.monthly)}</b>
            <span>{P.shopFree}</span>
          </p>
        </div>
      </div>
    </section>
  )
}

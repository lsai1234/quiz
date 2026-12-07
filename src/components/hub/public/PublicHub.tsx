'use client'

import Link from 'next/link'
import type { CSSProperties, ReactNode } from 'react'
import { Badge, Card, Ground, buttonSurface } from '@/components/system'
import { Icon, type IconName } from '@/components/ui/Icon'
import type { PublicHubView } from '@/lib/hub/public'

const title: CSSProperties = {
  fontFamily: 'var(--font-display)',
  fontSize: 'var(--text-display, 2.25rem)',
  fontWeight: 'var(--weight-strong)',
  letterSpacing: 'var(--tracking-title)',
  lineHeight: 'var(--leading-tight)',
  color: 'var(--ink-1)',
}
const h2: CSSProperties = {
  fontFamily: 'var(--font-display)',
  fontSize: 'var(--text-title)',
  fontWeight: 'var(--weight-strong)',
  letterSpacing: 'var(--tracking-title)',
  lineHeight: 'var(--leading-tight)',
  color: 'var(--ink-1)',
}
const strong: CSSProperties = { color: 'var(--ink-1)', fontSize: 'var(--text-body)', fontWeight: 'var(--weight-strong)', lineHeight: 'var(--leading-snug)' }
const body: CSSProperties = { color: 'var(--ink-2)', fontSize: 'var(--text-body-sm)', lineHeight: 'var(--leading-body)' }
const meta: CSSProperties = { color: 'var(--ink-2)', fontSize: 'var(--text-meta)', lineHeight: 'var(--leading-snug)' }
const col = (gap: string): CSSProperties => ({ display: 'flex', flexDirection: 'column', gap })

function Tile({ icon, name, children, id }: { icon: IconName; name: string; children: ReactNode; id: string }) {
  return (
    <Card as="article" padding="normal" className="h-full" data-hub-tile={id}>
      <div style={col('var(--space-3)')}>
        <div className="flex items-center" style={{ gap: 'var(--space-2)' }}>
          <span style={{ color: 'var(--accent)', display: 'inline-flex' }}><Icon name={icon} size={18} /></span>
          <h3 style={strong}>{name}</h3>
        </div>
        {children}
      </div>
    </Card>
  )
}

function Row({ when, what }: { when: string; what: string }) {
  return (
    <li className="flex items-baseline" style={{ gap: 'var(--space-3)' }}>
      <span style={{ ...meta, minWidth: '3.25rem', fontVariantNumeric: 'tabular-nums' }}>{when}</span>
      <span style={body}>{what}</span>
    </li>
  )
}

/**
 * `/hub`: the member hub, for anyone (an ad links here). What it is, what it
 * looks like, how long it lasts, what plan members get, and the ways to get
 * it. Each part shows only while its feature is on in the Founders Hub; the
 * tiles are drawn from the Test views' sample member (Alex, The Builder).
 */
export function PublicHub({ view }: { view: PublicHubView }) {
  const { sample, trainer } = view
  return (
    <Ground>
      <header className="flex items-center justify-between max-w-3xl mx-auto w-full" style={{ padding: 'var(--space-5) var(--space-4) var(--space-2)' }}>
        <Link href="/" aria-label="getCHRGD home" className="system-focus" style={{ ...strong, fontFamily: 'var(--font-display)', textDecoration: 'none', borderRadius: 'var(--radius-sm)' }}>
          getCHRGD
        </Link>
        <Link href="/shop" {...buttonSurface('ghost', 'sm')}>
          Shop
        </Link>
      </header>

      <main className="max-w-3xl mx-auto w-full" style={{ ...col('var(--space-8)'), padding: 'var(--space-4) var(--space-4) var(--space-12)' }}>
        <section style={col('var(--space-3)')}>
          <h1 style={title}>Your member hub</h1>
          <p style={{ ...body, fontSize: 'var(--text-body)' }} data-hub-price-line>
            {view.price != null ? `Free with every order. ${view.price} a month on its own.` : 'Free with every order.'}
          </p>
          <div className="flex flex-wrap" style={{ gap: 'var(--space-2)', marginTop: 'var(--space-2)' }}>
            <Link href="/quiz" {...buttonSurface('primary', 'md')} data-hub-action="quiz">Build your stack</Link>
            <Link href="/shop" {...buttonSurface('secondary', 'md')} data-hub-action="shop">Shop</Link>
          </div>
        </section>

        <section aria-labelledby="hub-inside" style={col('var(--space-4)')}>
          <h2 id="hub-inside" style={h2}>What’s inside</h2>
          <p style={meta}>An example member: {sample.firstName}, with a stack called {sample.stackName}.</p>
          <ul className="grid sm:grid-cols-2" style={{ gap: 'var(--space-3)' }}>
            <li>
              <Tile icon="sun" name="Today" id="today">
                <ul style={col('var(--space-2)')}>
                  {sample.today.map((r) => <Row key={r.when + r.what} when={r.when} what={r.what} />)}
                </ul>
              </Tile>
            </li>
            <li>
              <Tile icon="capsule" name="Your stack guide" id="guide">
                <p style={body}>What’s in the box, when to take each one, and when it runs out.</p>
                <div className="flex flex-wrap" style={{ gap: 'var(--space-2)' }}>
                  {sample.products.map((p) => <Badge key={p}>{p}</Badge>)}
                </div>
              </Tile>
            </li>
            {view.trainingPlan && (
              <li>
                <Tile icon="calendar" name="This week" id="week">
                  <p style={meta}>Your weekly training plan</p>
                  <ul style={col('var(--space-2)')}>
                    {sample.week.map((r) => <Row key={r.when} when={r.when} what={r.what} />)}
                  </ul>
                </Tile>
              </li>
            )}
            {trainer && (
              <li>
                <Tile icon="chat" name="Your trainer" id="trainer">
                  <div className="flex items-center" style={{ gap: 'var(--space-3)' }}>
                    {trainer.photoUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={trainer.photoUrl} alt="" width={48} height={48} style={{ width: 48, height: 48, borderRadius: 'var(--radius-pill)', objectFit: 'cover' }} />
                    ) : (
                      <span aria-hidden className="flex items-center justify-center" style={{ width: 48, height: 48, borderRadius: 'var(--radius-pill)', background: 'var(--accent-soft, var(--surface-2))', ...strong }}>
                        {trainer.name.charAt(0)}
                      </span>
                    )}
                    <div style={col('var(--space-1)')}>
                      <p style={strong} data-trainer-line>{trainer.name}, {trainer.description}</p>
                      {trainer.role && <p style={meta}>{trainer.role}</p>}
                    </div>
                  </div>
                  <p style={body}>Ask about your training. {trainer.name} replies within {trainer.replyHours} hours.</p>
                </Tile>
              </li>
            )}
          </ul>
        </section>

        <section aria-labelledby="hub-length" style={col('var(--space-3)')}>
          <h2 id="hub-length" style={h2}>How long it lasts</h2>
          <ul style={col('var(--space-2)')}>
            <li style={body}>90 days after a one-off order.</li>
            <li style={body}>As long as your plan runs, on a monthly plan.</li>
          </ul>
        </section>

        <section aria-labelledby="hub-plan" style={col('var(--space-3)')} data-hub-plan-perks>
          <h2 id="hub-plan" style={h2}>On a monthly plan</h2>
          <ul style={col('var(--space-2)')}>
            <li className="flex" style={{ ...body, gap: 'var(--space-2)' }}><span style={{ color: 'var(--accent)', display: 'inline-flex', marginTop: 3 }}><Icon name="box" size={16} /></span>Add extras to your next box at your plan saving, with no delivery charge.</li>
            {view.tryNewPct != null && (
              <li className="flex" style={{ ...body, gap: 'var(--space-2)' }} data-perk="try-new"><span style={{ color: 'var(--accent)', display: 'inline-flex', marginTop: 3 }}><Icon name="sparkle" size={16} /></span>Try something new at up to {view.tryNewPct}% off.</li>
            )}
            {view.giftBoxes.length > 0 && (
              <li className="flex" style={{ ...body, gap: 'var(--space-2)' }} data-perk="gifts"><span style={{ color: 'var(--accent)', display: 'inline-flex', marginTop: 3 }}><Icon name="gift" size={16} /></span>A thank-you gift in box {view.giftBoxes.join(' and box ')}.</li>
            )}
          </ul>
        </section>

        <section className="flex flex-wrap" style={{ gap: 'var(--space-2)' }}>
          <Link href="/quiz" {...buttonSurface('primary', 'lg')}>Build your stack</Link>
          <Link href="/shop" {...buttonSurface('secondary', 'lg')}>Shop</Link>
          {view.price != null && (
            <Link href="/shop/hub" {...buttonSurface('ghost', 'lg')} data-hub-action="on-its-own">
              Get the hub on its own · {view.price} a month
            </Link>
          )}
        </section>
      </main>
    </Ground>
  )
}

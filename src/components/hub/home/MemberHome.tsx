'use client'

import Link from 'next/link'
import { useEffect, useState, type ReactNode } from 'react'
import { Note, Skeleton, buttonSurface } from '@/components/system'
import type { IconName } from '@/components/ui/Icon'
import { HUB_COPY as C } from '@/lib/hub/copy'
import { HUB_PLAN_COPY } from '@/lib/hub-plan/copy'
import { billingDayPhrase } from '@/lib/recharge/billing-day'
import type { HubHome } from '@/lib/hub/home-types'
import { HubLoadProblem } from '../HubLoadProblem'
import { WelcomeCard } from '../welcome/WelcomeCard'
import { LinkOrder } from './AccountBits'
import { JoinOfferCard } from './MembershipCard'
import { SessionCard, TodayCard } from './TodayCard'
import { body, PageHead, RowLink, strong } from './ui'
import { useHubHome } from './useHubHome'

/**
 * Today, for everyone signed in: the day, this session, what to take, and
 * then a line for anything waiting (a reply, a box, a price), each on its own
 * tab. One request (`/api/hub/home`) feeds this, Stack and You.
 *
 * One blue button: setting the hub up while that's due, otherwise Start.
 */
type Arrival = 'joined' | 'arrived' | 'plan-exists'

/**
 * The first thing someone sees after they arrive, in the words of how they
 * came: what they now have, when it comes, and where the rest is.
 */
export function welcomeLine(arrival: Arrival, home: Pick<HubHome, 'plan' | 'access' | 'membership'>, where: 'hub' | 'setup' = 'hub'): string {
  const line = welcomeLineInHub(arrival, home)
  // In "Set up your hub" there's nothing below: the rest is in the hub.
  return where === 'setup' ? line.replace(' on Stack.', ' in your hub.').replace(' are all here.', ' are all in your hub.') : line
}

function welcomeLineInHub(arrival: Arrival, home: Pick<HubHome, 'plan' | 'access' | 'membership'>): string {
  if (arrival === 'joined') return HUB_PLAN_COPY.welcome
  if (arrival === 'plan-exists') return 'You already have a monthly plan, so we didn’t start a second one. Add to it, or put something in your next box, on Stack.'
  const plan = home.plan
  if (plan && plan.status !== 'cancelled') {
    const day = billingDayPhrase(plan.day)
    if (plan.source === 'shop') return `Your monthly basket is set up. It comes on ${day} of each month, at the shop’s price. What’s on it, and how to change it, is on Stack.`
    if (plan.source === 'bundle') return `Your bundle is set up and your first box is on its way. After that it comes on ${day} of each month. What’s on it, and how to change it, is on Stack.`
    return `Your plan is set up and your first box is on its way. After that it comes on ${day} of each month, and Today says when to take each product.`
  }
  // The hub on its own, just joined (from the quiz, `?welcome=1`).
  if (home.membership && home.membership.status !== 'cancelled') return HUB_PLAN_COPY.welcome
  if (home.access.state === 'member') return 'Your order is on its way. Your hub is open for 90 days: your guide, your order and buying again are all here.'
  return 'Welcome to your hub.'
}

export function MemberHome({ email, name, none }: { email: string; name: string | null; none?: ReactNode }) {
  const { home, failed, load } = useHubHome(email)

  // Just arrived: joined the hub on its own (`?joined=1`), came from a checkout
  // (`?welcome=…`), or tried to start a second plan (`?plan=exists`). Said once.
  const [welcome, setWelcome] = useState<Arrival | null>(null)
  useEffect(() => {
    const q = new URLSearchParams(window.location.search)
    const arrival: Arrival | null = q.get('plan') === 'exists' ? 'plan-exists' : q.get('joined') === '1' ? 'joined' : q.get('welcome') ? 'arrived' : null
    if (arrival) {
      setWelcome(arrival)
      window.history.replaceState(window.history.state, '', window.location.pathname)
    }
  }, [])

  // A link to member prices from when they were on this page.
  useEffect(() => {
    if (window.location.hash === '#deals') window.location.replace('/myhub/stack#deals')
  }, [])

  // Just arrived, with their hub still to set up: "Set up your hub" first, as its own experience.
  const leaving = Boolean(home?.welcome?.due && (welcome === 'joined' || welcome === 'arrived'))
  useEffect(() => {
    if (leaving) window.location.replace(`/myhub/welcome?from=${welcome}`)
  }, [leaving, welcome])

  if (failed && !home) return <HubLoadProblem what="hub" onRetry={load} />
  if (!home || leaving) {
    return (
      <div className="hub-page" aria-busy="true" data-hub-loading>
        {/* The shape of what's coming: the day, the session, the list. */}
        <Skeleton width="60%" height="calc(var(--space-8) * 2)" />
        <Skeleton width="100%" height="calc(var(--space-8) * 6)" radius="var(--radius-card)" />
        <Skeleton width="100%" height="calc(var(--space-8) * 8)" radius="var(--radius-card)" />
      </div>
    )
  }

  // Never ordered: the hub hasn't opened yet, and the no-plan screen says why and what to do.
  if (home.access.state === 'none' && none) {
    return (
      <div className="hub-page" data-member-home data-hub-state="none">
        {home.confirmEmail && <LinkOrder own={home.confirmEmail} onLinked={() => void load()} />}
        {none}
        {home.joinOffer && <JoinOfferCard monthly={home.joinOffer.monthly} />}
        <LinkOrder onLinked={() => void load()} />
      </div>
    )
  }

  const open = home.access.state === 'subscriber' || home.access.state === 'member'
  const settingUp = Boolean(home.welcome?.due)
  const t = home.training
  const now = new Date()
  const waiting = waitingRows(home)

  return (
    <div className="hub-page" data-member-home data-hub-state={home.access.state}>
      <PageHead
        title={now.toLocaleDateString('en-GB', { weekday: 'long' })}
        sub={[C.hello(now.getHours(), home.firstName ?? (name ? name.trim().split(/\s+/)[0] : null)), t?.hasPlan ? C.weekSoFar(t.done, t.planned) : ''].filter(Boolean).join(' ')}
      />

      {welcome && (
        <div data-hub-welcome>
          <Note tone={welcome === 'plan-exists' ? 'info' : 'positive'} icon={welcome === 'plan-exists' ? 'info' : 'check'} live="polite">
            {welcomeLine(welcome, home)}
          </Note>
        </div>
      )}
      {settingUp && <WelcomeCard onDismissed={() => void load()} />}

      {home.access.state === 'ended' && <Ended />}
      {!open && home.joinOffer && <JoinOfferCard monthly={home.joinOffer.monthly} />}

      {open && home.todaySession && <SessionCard session={home.todaySession} quiet={settingUp} />}
      {open && !home.todaySession && t?.hasPlan && t.next && (
        <div data-rest-day>
          <h2 className="hub-name" style={{ fontSize: 'var(--text-headline)' }}>
            {C.restDay}
          </h2>
          <p style={{ ...body, marginTop: 'var(--space-1)' }}>{C.restNext(t.next.title, LONG_DAYS[t.next.day])}</p>
        </div>
      )}

      {open && home.today && (
        // Keyed on the day: the list holds its ticks, and a new day brings new times.
        <TodayCard
          key={dayKey(home)}
          items={home.today.items}
          hidden={home.today.hidden}
          onArranged={() => void load()}
          alone={!home.todaySession}
          day={home.guide?.day ?? null}
          onDayChanged={() => void load()}
        />
      )}

      {waiting.length > 0 && (
        <ul className="hub-list" data-hub-waiting>
          {waiting.map((r) => (
            <li key={r.data}>
              <RowLink {...r} />
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

const LONG_DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

function dayKey(home: HubHome): string {
  const d = home.guide?.day
  return d ? [home.today?.date, d.wake, d.bed, d.trainAt, (d.trainWeekdays ?? []).join(''), d.pattern, (d.week ?? []).map((w) => `${w.wake}-${w.bed}`).join(',')].join('|') : 'no-guide'
}

/** A line each for what's waiting on the other tabs; nothing that isn't. */
function waitingRows(home: HubHome): { data: string; href: string; icon: IconName; title: string; line: string }[] {
  const open = home.access.state === 'subscriber' || home.access.state === 'member'
  const box = home.plan?.status === 'active' ? home.plan.nextBox : null
  return [
    home.confirmEmail ? { data: 'confirm', href: '/myhub/you', icon: 'user' as const, title: C.rowConfirm, line: C.rowConfirmLine } : null,
    open && home.trainer && home.trainer.unread > 0
      ? { data: 'trainer', href: '/myhub/trainer', icon: 'chat' as const, title: C.rowTrainer(home.trainer.name, home.trainer.unread), line: C.rowTrainerLine }
      : null,
    open && home.training && !home.training.hasPlan && !home.welcome?.due ? { data: 'training', href: '/myhub/training', icon: 'dumbbell' as const, title: C.rowPlan, line: C.rowPlanLine } : null,
    home.checkIn?.due && !home.checkIn.stopped ? { data: 'checkin', href: `/checkin/${home.checkIn.token}`, icon: 'sparkle' as const, title: C.rowCheckIn, line: C.rowCheckInLine } : null,
    open && home.deals?.best ? { data: 'deals', href: '/myhub/stack#deals', icon: 'star' as const, title: C.rowDeal(home.deals.best.short), line: `£${home.deals.best.total.toFixed(2)}` } : null,
    box
      ? {
          data: 'box',
          href: '/myhub/stack',
          icon: 'box' as const,
          title: C.rowNextBox(new Date(box.date).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })),
          line: C.rowNextBoxLine(box.items.length),
        }
      : null,
  ].filter((r) => r !== null)
}

/** The 90 days are over: what's still here, and the way back in. */
function Ended() {
  const again = buttonSurface('primary', 'lg')
  return (
    <div data-hub-ended>
      <p style={strong}>{C.endedTitle}</p>
      <p style={{ ...body, marginTop: 'var(--space-1)' }}>{C.endedBody}</p>
      <div style={{ marginTop: 'var(--space-4)' }}>
        <Link href="/quiz" className={again.className} style={again.style}>
          {C.endedCta}
        </Link>
      </div>
    </div>
  )
}

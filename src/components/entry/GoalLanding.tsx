'use client'

import Link from 'next/link'
import { Button, buttonSurface } from '@/components/system'
import { Foot, Frame, Title } from '@/components/quiz/quick/Frame'
import { body, meta, stack, strong } from '@/components/training/styles'
import { Icon } from '@/components/ui/Icon'
import { AMP_CONSULT, CHOOSER, GOAL_LANDING as C } from '@/lib/entry-copy'
import type { GoalLandingData } from '@/lib/goals/landing'

const money = (n: number) => `£${n.toFixed(2)}`

/**
 * A goal's own screen: `/quiz?goal={slug}`, where an ad for that goal lands.
 *
 * The goal's name only (no symptoms, no "Are you…?"), what it's worked out
 * from, what's often picked, and one button. The other ways round (the Amp
 * Consult, the goal's shelf, its ready-made stack) are plain lines under it.
 * Every word is from `lib/entry-copy.ts`, every fact from `lib/goals/landing.ts`.
 */
export function GoalLanding({ data, onStart }: { data: GoalLandingData; onStart: () => void }) {
  const shop = buttonSurface('ghost', 'sm')
  return (
    <Frame
      end={
        <Link href="/shop" className={shop.className} style={shop.style}>
          {CHOOSER.shop}
        </Link>
      }
    >
      <div style={{ ...stack('var(--space-6)'), flex: 1 }} data-goal-landing={data.slug}>
        <header>
          <Title>{C.heading(data.label)}</Title>
          <p style={{ ...body, fontSize: 'var(--text-lead)', marginTop: 'var(--space-3)' }}>{C.lede}</p>
        </header>

        {data.often.length > 0 && (
          <section>
            <h2 style={strong}>{C.often}</h2>
            <p style={{ ...body, fontSize: 'var(--text-body)', marginTop: 'var(--space-1)' }} data-often>
              {data.often.join(', ')}
            </p>
          </section>
        )}
        <p style={body} data-hub-line>
          {C.hub(data.hub.trainingPlan)}
        </p>

        <ul className="hub-list">
          {data.consult && (
            <Way href={`/consult?goal=${encodeURIComponent(data.slug)}`} title={C.consult} sub={`${AMP_CONSULT.name}, ${AMP_CONSULT.length}`} testId="goal-consult" />
          )}
          {data.bundle && (
            <Way
              href={`/bundles/${data.bundle.slug}`}
              title={`${C.stack}: ${data.bundle.name}`}
              sub={`Once ${money(data.bundle.price)}${data.bundle.monthly != null ? `, or every month ${money(data.bundle.monthly)}` : ''}`}
              testId="goal-bundle"
            />
          )}
          <Way href={`/shop?goal=${encodeURIComponent(data.slug)}`} title={C.browse} testId="goal-browse" />
        </ul>
      </div>
      <Foot>
        <p style={{ ...meta, textAlign: 'center' }} data-question-count>
          {C.length(data.questions)}
        </p>
        <Button variant="primary" size="lg" fullWidth onClick={onStart} data-testid="goal-start">
          {C.start}
        </Button>
      </Foot>
    </Frame>
  )
}

function Way({ href, title, sub, testId }: { href: string; title: string; sub?: string; testId: string }) {
  return (
    <li>
      <Link href={href} className="hub-row-link system-focus" data-testid={testId}>
        <span className="min-w-0 flex-1">
          <span style={{ ...strong, display: 'block' }}>{title}</span>
          {sub && <span style={{ ...meta, display: 'block' }}>{sub}</span>}
        </span>
        <Icon name="chevron-right" size={18} />
      </Link>
    </li>
  )
}

'use client'

import Link from 'next/link'
import { useState } from 'react'
import { Button, buttonSurface } from '@/components/system'
import { body, meta, stack, strong } from '@/components/training/styles'
import { Icon } from '@/components/ui/Icon'
import { AMP_CONSULT, CHOOSER as C } from '@/lib/entry-copy'
import type { HeroOffer } from '@/lib/experiments/consult'
import { quickSteps } from '@/lib/quick-quiz/quiz'
import type { Goal } from '@/lib/types'
import { Foot, Frame, Title } from '@/components/quiz/quick/Frame'
import { GoalPicker } from '@/components/quiz/quick/GoalPicker'

interface Props {
  /** Start the Quick quiz with these goals, in the order they were tapped. */
  onStart: (goals: Goal[]) => void
  /** The Amp Consult. Omitted, it isn't offered. */
  onEnterConsult?: () => void
  /** Which ways in this visitor gets (Founders Hub → Consult rollout). */
  offer?: HeroOffer
  /** Goals too few products in stock are for. */
  hidden?: readonly Goal[]
  /** A quiz they'd started on this device. */
  resume?: { /** They finished it: there's a box to go back to. */ done?: boolean; onResume: () => void; onFresh: () => void } | null
}

/**
 * `/quiz`: the Quick quiz's first question, straight away. The Amp Consult is
 * the longer way round, one line under it, and the shop is in the corner. Its
 * line is part of the page from the start, so nothing moves once it's loaded.
 */
export function Act1Hero({ onStart, onEnterConsult, offer = 'quiz-only', hidden, resume }: Props) {
  const [goals, setGoals] = useState<Goal[]>([])
  const consultOnly = offer === 'consult-only' && Boolean(onEnterConsult)
  const shop = buttonSurface('ghost', 'sm')

  return (
    <Frame
      end={
        <Link href="/shop" className={shop.className} style={shop.style} data-chooser-shop>
          {C.shop}
        </Link>
      }
    >
      <div style={{ ...stack('var(--space-6)'), flex: 1 }} data-chooser>
        <header>
          <Title>{consultOnly ? C.consultHeading : C.heading}</Title>
          <p style={{ ...body, fontSize: 'var(--text-body)', marginTop: 'var(--space-2)' }}>{consultOnly ? AMP_CONSULT.promise : C.help}</p>
        </header>

        {resume && (
          <div className="flex flex-wrap items-center" style={{ gap: 'var(--space-2)', padding: 'var(--space-3) var(--space-4)', borderRadius: 'var(--radius-row)', background: 'var(--surface-2)' }} data-resume>
            <p style={{ ...strong, flex: 1, minWidth: 'max-content' }}>{resume.done ? C.resumeDone : C.resume}</p>
            <Button variant="secondary" size="sm" onClick={resume.onResume}>
              {resume.done ? C.resumeDoneButton : C.resumeButton}
            </Button>
            <Button variant="ghost" size="sm" onClick={resume.onFresh}>
              {C.startAgain}
            </Button>
          </div>
        )}

        {!consultOnly && <GoalPicker goals={goals} hidden={hidden} onChange={setGoals} />}

        {!consultOnly && offer !== 'quiz-only' && onEnterConsult && (
          <button type="button" onClick={onEnterConsult} className="system-focus flex w-full items-center text-left" style={{ gap: 'var(--space-3)', minHeight: 'var(--control-lg)', padding: 'var(--space-3) 0', borderBlock: '1px solid var(--edge)' }} data-testid="enter-consult">
            <span className="min-w-0 flex-1">
              <span style={{ ...strong, display: 'block' }}>{C.deeper}</span>
              <span style={{ ...meta, display: 'block' }}>
                {AMP_CONSULT.name}, {AMP_CONSULT.length}
              </span>
            </span>
            <Icon name="chevron-right" size={18} />
          </button>
        )}
      </div>

      <Foot>
        {consultOnly ? (
          <Button variant="primary" size="lg" fullWidth onClick={onEnterConsult} data-testid="enter-consult">
            {C.deeperStart}
          </Button>
        ) : (
          <>
            <p style={{ ...meta, textAlign: 'center' }} aria-live="polite">
              {goals.length ? C.length(quickSteps(goals).length - 1) : C.pickOne}
            </p>
            <Button variant="primary" size="lg" fullWidth disabled={goals.length === 0} onClick={() => onStart(goals)} data-chooser-start>
              {C.start}
            </Button>
          </>
        )}
      </Foot>
    </Frame>
  )
}

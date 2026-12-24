'use client'

/**
 * Act 1: the chooser. `/quiz` with no goal in the link.
 *
 * Ads send people here, so the first thing on screen is the choice between
 * the ways to a stack, each with who it's for and how long it takes:
 *
 *   I know my goals      the quick quiz, about a minute. The goals are right
 *                        on the card: pick as many as you like, then start.
 *                        (An ad for one goal still opens that goal's own
 *                        screen, `/quiz?goal={slug}`, `GoalLanding`.)
 *   Help me work it out  the Amp Consult, 1 to 6 minutes.
 *   I know what I want   the shop.
 *
 * Which cards show follows the hub's consult rollout (`offer`): quiz only,
 * both, or the consult alone. No intro animation: a link straight here shows
 * the screen at once. Every word is from `lib/entry-copy.ts`.
 */

import Link from 'next/link'
import { useState } from 'react'
import { AMP_CONSULT, CHOOSER, QUICK_QUIZ, withLength } from '@/lib/entry-copy'
import { GOAL_SETUP, goalLabelOf } from '@/lib/goals/setup'
import type { Goal } from '@/lib/types'
import type { HeroOffer } from '@/lib/experiments/consult'
import { EntryHeader } from '@/components/entry/EntryHeader'
import { QuizIcon } from '@/components/quiz/QuizIcon'

interface Props {
  /** Start the quick quiz with these goals, in the order they were picked. */
  onStart: (goals: Goal[]) => void
  /** The Amp Consult. Omitted, its card isn't shown. */
  onEnterConsult?: () => void
  /** Which ways in this visitor gets (hub: Consult rollout). Quiz only by default. */
  offer?: HeroOffer
  reducedMotion?: boolean
}

const GROUPS = [
  { label: 'Training', track: 'performance' as const },
  { label: 'Everyday', track: 'wellbeing' as const },
]

const CHIP =
  'inline-flex items-center gap-1.5 min-h-[40px] rounded-full text-[14px] border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00D4FF]/70 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0A0A0A]'
const CHIP_OFF = 'px-3.5 font-medium text-white/90 border-white/15 bg-white/[0.04] hover:border-[#00D4FF]/60 hover:text-white'
const CHIP_ON = 'pl-2.5 pr-3.5 font-semibold text-[#0A0A0A] border-[#00D4FF] bg-[#00D4FF]'

export function Act1Hero({ onStart, onEnterConsult, offer = 'quiz-only' }: Props) {
  const [picked, setPicked] = useState<Goal[]>([])
  const toggle = (g: Goal) => setPicked((xs) => (xs.includes(g) ? xs.filter((x) => x !== g) : [...xs, g]))
  const showQuiz = offer !== 'consult-only' || !onEnterConsult
  const showConsult = offer !== 'quiz-only' && Boolean(onEnterConsult)

  return (
    <section
      className="relative bg-[#0A0A0A] text-white overflow-clip flex flex-col"
      style={{ minHeight: 'var(--app-height, 100dvh)' }}
      data-chooser
    >
      <div
        aria-hidden
        className="absolute inset-0 pointer-events-none"
        style={{ background: 'radial-gradient(ellipse 80% 45% at 15% 8%, rgba(0,212,255,0.11), transparent 70%)' }}
      />
      <EntryHeader />

      <div className="relative z-10 flex-1 flex flex-col px-5 pt-3 pb-10 max-w-lg mx-auto w-full">
        <h1 className="text-[2.1rem] leading-[1.05] font-black tracking-[-0.02em]" style={{ fontFamily: 'var(--font-display)' }}>
          {CHOOSER.heading}
        </h1>

        <div className="mt-5 flex flex-col gap-3">
          {showQuiz && (
            <section className="rounded-2xl border border-white/12 bg-white/[0.03] p-4" aria-labelledby="chooser-quiz" data-chooser-quiz>
              <p className="text-[12px] font-semibold text-[#00D4FF]" style={{ fontFamily: 'var(--font-display)' }}>
                {withLength(QUICK_QUIZ)}
              </p>
              <h2 id="chooser-quiz" className="mt-1 text-[1.35rem] font-bold leading-tight" style={{ fontFamily: 'var(--font-display)' }}>
                {CHOOSER.knowGoal}
              </h2>
              <p className="mt-1 text-[14px] text-white/70">{QUICK_QUIZ.promise}</p>
              <p className="mt-0.5 text-[14px] text-white/70">{CHOOSER.pickHint}</p>
              {GROUPS.map((g) => (
                <div key={g.track} className="mt-3">
                  <p className="text-[12px] font-semibold text-white/60 mb-2" id={`chooser-${g.track}`}>{g.label}</p>
                  <ul className="flex flex-wrap gap-2" aria-labelledby={`chooser-${g.track}`}>
                    {GOAL_SETUP.filter((s) => s.track === g.track).map((s) => {
                      const on = picked.includes(s.goal)
                      return (
                        <li key={s.slug}>
                          <button type="button" aria-pressed={on} onClick={() => toggle(s.goal)} className={`${CHIP} ${on ? CHIP_ON : CHIP_OFF}`} data-goal-pick={s.slug}>
                            {on && (
                              <svg width="14" height="14" viewBox="0 0 20 20" fill="none" aria-hidden>
                                <path d="M5 10.5L8.5 14L15 7" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
                              </svg>
                            )}
                            {goalLabelOf(s)}
                          </button>
                        </li>
                      )
                    })}
                  </ul>
                </div>
              ))}
              {/* Stays in reach at the foot of the screen while the card is taller than it. */}
              <div className="sticky z-10 mt-4" style={{ bottom: 'max(12px, env(safe-area-inset-bottom))' }}>
                <button
                  type="button"
                  disabled={picked.length === 0}
                  onClick={() => onStart(picked)}
                  className={`w-full min-h-[52px] rounded-xl text-[15px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${
                    picked.length ? 'bg-[#00D4FF] text-[#0A0A0A]' : 'bg-[#1c1c1c] text-white/70 cursor-not-allowed'
                  }`}
                  style={{ fontFamily: 'var(--font-display)' }}
                  data-chooser-start
                >
                  <span aria-live="polite">{picked.length ? CHOOSER.start(picked.length) : CHOOSER.pickOne}</span>
                </button>
              </div>
            </section>
          )}

          {showConsult && (
            <button
              type="button"
              onClick={onEnterConsult}
              data-testid="enter-consult"
              className="group w-full flex items-center gap-4 rounded-2xl border border-[#00D4FF]/35 bg-[#00D4FF]/[0.05] px-4 py-3.5 text-left transition-colors hover:border-[#00D4FF]/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00D4FF]/70"
            >
              <QuizIcon name="bolt" size={24} className="shrink-0 text-[#00D4FF]" />
              <span className="flex-1 min-w-0">
                <span className="block text-[12px] font-semibold text-[#00D4FF]" style={{ fontFamily: 'var(--font-display)' }}>
                  {withLength(AMP_CONSULT)}
                </span>
                <span className="mt-1 block text-[1.35rem] font-bold leading-tight" style={{ fontFamily: 'var(--font-display)' }}>
                  {CHOOSER.workItOut}
                </span>
                <span className="mt-1 block text-[14px] text-white/70">{AMP_CONSULT.promise}</span>
              </span>
              <svg width="16" height="16" viewBox="0 0 20 20" fill="none" aria-hidden className="text-white/50 shrink-0 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none">
                <path d="M8 4L14 10L8 16" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          )}
        </div>

        <p className="mt-6 text-[14px] text-white/70">
          {CHOOSER.shopLead}{' '}
          <span aria-hidden>→</span>{' '}
          <Link
            href="/shop"
            className="font-semibold text-white underline underline-offset-4 decoration-white/40 hover:decoration-white rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00D4FF]/70"
            data-chooser-shop
          >
            {CHOOSER.shop}
          </Link>
        </p>
      </div>
    </section>
  )
}

'use client'

import Link from 'next/link'
import { useState } from 'react'
import { Amp } from '@/components/consult/Amp'
import { AMP_CONSULT, GOAL_LANDING, QUICK_QUIZ, withLength } from '@/lib/entry-copy'
import type { GoalLandingData } from '@/lib/goals/landing'
import type { GoalTrack } from '@/lib/goals/setup'
import { EntryHeader } from './EntryHeader'
// Amp's tokens, scoped to `.amp-consult` (only Amp sits inside the scope here).
import '@/app/consult.css'

const pounds = (n: number) => `£${Number.isInteger(n) ? n : n.toFixed(2)}`
const money = (n: number) => `£${n.toFixed(2)}`

interface Props {
  data: GoalLandingData
  /** Start the quick quiz from this goal, on this track. */
  onStart: (track: GoalTrack) => void
}

/**
 * A goal's own screen: `/quiz?goal={slug}`, where an ad for that goal lands.
 *
 * Says what the stack is for (the goal's name only: no symptoms, no "Are
 * you…?"), what it is built around, what often goes in it, how long the quiz
 * takes and what comes with an order, then one button. The ways out (the Amp
 * Consult, the goal's shelf, its Session Stack) sit under the button. Every
 * word is from `lib/entry-copy.ts`, every fact from `lib/goals/landing.ts`.
 *
 * No intro animation: someone who tapped an ad sees the screen at once.
 */
/** One way to build it: both cards share this, so neither reads as the main one. */
const CARD =
  'block w-full text-left rounded-2xl border border-white/15 bg-white/[0.04] p-4 min-h-[96px] hover:border-[#00D4FF]/60 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00D4FF]/70'

export function GoalLanding({ data, onStart }: Props) {
  const [trains, setTrains] = useState(false)
  const track: GoalTrack = data.track === 'wellbeing' && trains ? 'performance' : data.track
  const hubLine = GOAL_LANDING.hub(data.hub.price != null ? pounds(data.hub.price) : null, data.hub.trainingPlan)

  return (
    <section
      className="relative bg-[#0A0A0A] text-white overflow-hidden flex flex-col"
      style={{ minHeight: 'var(--app-height, 100dvh)' }}
      data-goal-landing={data.slug}
    >
      <div
        aria-hidden
        className="absolute inset-0 pointer-events-none"
        style={{ background: 'radial-gradient(ellipse 80% 45% at 85% 12%, rgba(0,212,255,0.12), transparent 70%)' }}
      />
      <EntryHeader />

      <div className="relative z-10 flex-1 flex flex-col px-5 pt-4 pb-10 max-w-lg mx-auto w-full">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <span
              className="inline-flex items-center px-2.5 py-1 rounded-full text-[12px] font-semibold text-[#00D4FF] border border-[#00D4FF]/35"
              style={{ fontFamily: 'var(--font-display)' }}
              data-goal-selected
            >
              <span aria-hidden className="mr-1.5">✓</span>
              {data.label}
            </span>
            <h1
              className="mt-3 text-[2.15rem] leading-[1.05] font-black tracking-[-0.02em]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {GOAL_LANDING.heading(data.name)}
            </h1>
          </div>
          <span className="amp-consult shrink-0 mt-1" style={{ display: 'inline-flex', background: 'transparent' }}>
            <Amp state={data.amp} size="md" />
          </span>
        </div>

        <p className="mt-3 text-[15px] leading-snug text-white/75" data-track-line>
          {GOAL_LANDING.trackLine[track]}
        </p>

        {data.track === 'wellbeing' && (
          <button
            type="button"
            aria-pressed={trains}
            onClick={() => setTrains((t) => !t)}
            className={`mt-3 self-start inline-flex items-center gap-2 pl-2 pr-3 py-1.5 rounded-full text-[13px] font-semibold border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00D4FF]/70 ${
              trains ? 'bg-[#00D4FF] text-[#0A0A0A] border-[#00D4FF]' : 'text-white/85 border-white/25 hover:border-white/50'
            }`}
            data-train-too
          >
            <span
              aria-hidden
              className={`w-4 h-4 rounded-full flex items-center justify-center border ${trains ? 'border-[#0A0A0A]' : 'border-white/50'}`}
            >
              {trains && (
                <svg width="10" height="10" viewBox="0 0 20 20" fill="none">
                  <path d="M5 10.5L8.5 14L15 7" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              )}
            </span>
            {trains ? GOAL_LANDING.trainTooOn : GOAL_LANDING.trainToo}
          </button>
        )}

        {data.often.length > 0 && (
          <div className="mt-5">
            <p className="text-[13px] font-semibold text-white/65" style={{ fontFamily: 'var(--font-display)' }}>
              {GOAL_LANDING.often}
            </p>
            <ul className="mt-2 flex flex-wrap gap-2" data-often>
              {data.often.map((name) => (
                <li key={name} className="px-3 py-1.5 rounded-lg text-[13px] text-white/90 bg-white/[0.06] border border-white/10">
                  {name}
                </li>
              ))}
            </ul>
          </div>
        )}

        <p className="mt-5 text-[13px] leading-relaxed text-white/65" data-hub-line>
          {hubLine}
        </p>

        {/* The two ways to build it, as equals: neither picked, bigger or brighter. */}
        <div className={`mt-6 grid gap-3 ${data.consult ? 'sm:grid-cols-2' : ''}`} role="group" aria-label={GOAL_LANDING.choose}>
          <button type="button" onClick={() => onStart(track)} className={CARD} data-testid="goal-start">
            <span className="block text-[17px] font-bold leading-tight text-white" style={{ fontFamily: 'var(--font-display)' }}>
              {withLength(QUICK_QUIZ)}
            </span>
            <span className="mt-1.5 block text-[14px] leading-snug text-white/70" data-question-count>
              {GOAL_LANDING.quickCard(data.questions[track])}
            </span>
          </button>
          {data.consult && (
            <Link href={`/consult?goal=${encodeURIComponent(data.slug)}`} className={CARD} data-testid="goal-consult">
              <span className="block text-[17px] font-bold leading-tight text-white" style={{ fontFamily: 'var(--font-display)' }}>
                {withLength(AMP_CONSULT)}
              </span>
              <span className="mt-1.5 block text-[14px] leading-snug text-white/70">{GOAL_LANDING.consultCard}</span>
            </Link>
          )}
        </div>

        <div className="mt-5 text-[14px]">
          <Link
            href={`/shop?goal=${encodeURIComponent(data.slug)}`}
            className="text-white/85 underline underline-offset-4 decoration-white/30 hover:text-white rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00D4FF]/70"
            data-goal-browse
          >
            {GOAL_LANDING.browse(data.name)}
          </Link>
        </div>

        {data.bundle && (
          <Link
            href={`/bundles/${data.bundle.slug}`}
            className="group mt-8 block rounded-2xl border border-white/12 bg-white/[0.03] p-4 hover:border-[#00D4FF]/50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00D4FF]/70"
            data-goal-bundle={data.bundle.slug}
          >
            <span className="block text-[12px] font-semibold text-white/60">{GOAL_LANDING.stack}</span>
            <span className="mt-1 block text-[17px] font-bold" style={{ fontFamily: 'var(--font-display)' }}>{data.bundle.name}</span>
            {data.bundle.tagline && <span className="mt-0.5 block text-[13px] text-white/65">{data.bundle.tagline}</span>}
            <span className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-white/85">
              <span>Once {money(data.bundle.price)}</span>
              {data.bundle.monthly != null && <span>Every month {money(data.bundle.monthly)}</span>}
            </span>
          </Link>
        )}
      </div>
    </section>
  )
}

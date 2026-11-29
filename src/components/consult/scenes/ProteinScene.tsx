'use client'

import { useEffect, useRef } from 'react'
import { useReducedMotion } from '@/hooks/useReducedMotion'
import type { WeightBand } from '@/lib/types'
import { PORTION_LABEL, PORTION_SIZES, type PortionSize } from '@/lib/quiz-v2/protein'
import { readPlate } from '@/lib/consult/plate'
import {
  MEALS,
  MEAL_HELP,
  MEAL_NAME,
  MEAL_OPTIONS,
  MEAL_PROMPT,
  PROTEIN_BASIS_LINE,
  PROTEIN_COPY,
  mealsDone,
  measuredProtein,
  optionSub,
  proteinBasis,
  proteinIntake,
  proteinVerdictLine,
  type ProteinAnswer,
} from '@/lib/consult/protein'
import { Chip, Hint, QuietLink, Segmented, Tile, radioArrows } from '../controls'
import type { SceneProps } from './registry'

/**
 * The protein check (Phase 5 proposal 2), rebuilt as one way to answer
 * (`lib/consult/protein.ts` explains why):
 *
 *   - A meal at a time, four taps. Each option is an amount with examples,
 *     the examples following the plate they built a screen earlier. A meal
 *     already answered becomes a chip; tapping it asks that meal again.
 *   - Then their portions and, optionally, their weight, which is what turns
 *     the estimate into a number against a range. The target is never shown
 *     before the estimate (it would anchor it).
 *   - "I'm not sure, skip this" is always there, and costs nothing.
 *   - By keyboard, the arrows move between a meal's options without picking
 *     (picking moves on, so arrowing must not), Space or Enter picks, and
 *     focus follows to the next meal rather than falling back to the page.
 *   - The verdict has a slot reserved from first paint, so nothing jumps when
 *     it arrives under a thumb on its way to Next.
 */

const WEIGHTS: [WeightBand, string][] = [
  ['under-60', 'Under 60kg'],
  ['60-75', '60–75kg'],
  ['75-90', '75–90kg'],
  ['90-105', '90–105kg'],
  ['105-plus', '105kg+'],
]

const meta = { fontSize: 'var(--amp-text-meta)', color: 'var(--amp-ink-2)', lineHeight: 'var(--amp-leading-body)' } as const
const prompt = { fontWeight: 'var(--amp-weight-bold)', fontSize: 'var(--amp-text-lead)', lineHeight: 'var(--amp-leading-tight)' } as const

export function ProteinScene({ answers, onAnswer, comfort }: SceneProps) {
  const p = answers.protein
  const skipped = p?.door === 'ask'
  const plant = Boolean(answers.plate && readPlate(answers.plate).plantBased)
  const write = (patch: Partial<ProteinAnswer>) =>
    onAnswer({ protein: { weight: p?.weight ?? null, door: p?.door ?? 'count', picks: p?.picks ?? [], portions: p?.portions ?? 'average', ...patch } })
  // A day saved before the rebuild ('day') is still an answer; the meals start empty.
  const picks = p?.door === 'count' ? p.picks : []
  // Picking a meal swaps its options for the next meal's, taking focus with
  // them; put it on the next thing to answer, so a keyboard keeps its place.
  const root = useRef<HTMLDivElement>(null)
  const moved = useRef(false)
  const pick = (id: string) => {
    moved.current = true
    write({ door: 'count', picks: [...picks, id] })
  }

  const done = mealsDone(p)
  const meal = skipped ? null : MEALS.find((m) => !done.includes(m)) ?? null
  const counted = !skipped && meal === null
  const measure = measuredProtein(answers)
  const intake = proteinIntake(p)
  const verdict = measure ? proteinVerdictLine(measure) : null
  // The number sits under the choices, often below the fold on a phone: bring
  // it into view when it first has something to say, so the tap that made it
  // shows its answer. The slot's height is reserved, so nothing else moves.
  const slot = useRef<HTMLDivElement>(null)
  const reduced = useReducedMotion()
  const said = intake !== null && p?.door === 'count'
  useEffect(() => {
    if (said) slot.current?.scrollIntoView({ block: 'center', behavior: reduced ? 'auto' : 'smooth' })
  }, [said, reduced])
  useEffect(() => {
    if (!moved.current) return
    moved.current = false
    const into = root.current
    const next = into?.querySelector<HTMLElement>('[role="radio"][aria-checked="true"]') ?? into?.querySelector<HTMLElement>('[role="radio"]')
    next?.focus({ preventScroll: true })
  }, [meal, counted])

  return (
    <div ref={root} className="flex flex-col" style={{ gap: 'var(--amp-space-4)' }}>
      {done.length > 0 && (
        <div className="flex flex-wrap" style={{ gap: 'var(--amp-space-2)' }} aria-label="Meals so far">
          {done.map((m) => {
            const o = MEAL_OPTIONS.find((x) => x.meal === m && picks.includes(x.id))!
            return <Chip key={m} label={`${MEAL_NAME[m]}: ${o.label}`} selected onToggle={() => write({ door: 'count', picks: picks.filter((id) => id !== o.id) })} />
          })}
        </div>
      )}

      {meal && (
        <div className="flex flex-col" style={{ gap: 'var(--amp-space-2)' }}>
          <div>
            <p style={prompt}>{MEAL_PROMPT[meal]}</p>
            {MEAL_HELP[meal] && <p style={{ ...meta, marginTop: 'var(--amp-space-1)' }}>{MEAL_HELP[meal]}</p>}
          </div>
          <div role="radiogroup" aria-label={MEAL_PROMPT[meal]} className="flex flex-col" style={{ gap: 'var(--amp-space-2)' }} onKeyDown={(e) => radioArrows(e, false)}>
            {MEAL_OPTIONS.filter((o) => o.meal === meal).map((o) => (
              <Tile key={o.id} kind="radio" layout="row" label={o.label} sub={optionSub(o, plant)} selected={false} onSelect={() => pick(o.id)} />
            ))}
          </div>
        </div>
      )}

      {skipped ? (
        <div className="flex flex-col items-center" style={{ gap: 'var(--amp-space-1)' }}>
          <Hint tone="go">{PROTEIN_COPY.skipped}</Hint>
          <QuietLink onClick={() => write({ door: 'count', picks: [] })}>{PROTEIN_COPY.unskip}</QuietLink>
        </div>
      ) : (
        !counted && (
          <div>
            <QuietLink onClick={() => write({ door: 'ask', picks: [] })}>{PROTEIN_COPY.noIdea}</QuietLink>
          </div>
        )
      )}

      {counted && (
        <>
          <Segmented<PortionSize>
            label={PROTEIN_COPY.portions}
            options={PORTION_SIZES.map((s) => ({ value: s, label: PORTION_LABEL[s] }))}
            value={p?.portions ?? 'average'}
            onChange={(portions) => write({ portions })}
          />
          {/* Weight, optional, last: it only turns the estimate into a number. */}
          <div role="group" aria-label={PROTEIN_COPY.weightAsk} className="flex flex-col" style={{ gap: 'var(--amp-space-2)' }}>
            <p style={prompt}>{PROTEIN_COPY.weightAsk}</p>
            <div className="flex flex-wrap" style={{ gap: 'var(--amp-space-2)' }}>
              {WEIGHTS.map(([band, label]) => (
                <Chip key={band} label={label} selected={p?.weight === band} onToggle={() => write({ weight: p?.weight === band ? null : band })} />
              ))}
            </div>
            <p style={meta}>
              <span>{PROTEIN_COPY.weightWhy}</span> <span>{PROTEIN_BASIS_LINE[proteinBasis(answers)]}</span>
            </p>
          </div>
        </>
      )}

      {/* Reserved from first paint: the verdict arrives without moving anything. */}
      <div ref={slot} aria-live="polite" data-protein-verdict style={{ minHeight: counted ? 'calc(var(--amp-space-10) + var(--amp-space-4))' : undefined }}>
        {counted && verdict ? (
          <div style={{ padding: 'var(--amp-space-3) var(--amp-space-4)', borderRadius: 'var(--amp-radius-tile)', border: 'var(--amp-hairline) solid var(--amp-accent-line)', background: 'var(--amp-accent-fill)' }}>
            <p style={{ fontWeight: 'var(--amp-weight-bold)' }}>{verdict.headline}</p>
            <p style={{ ...meta, marginTop: 'var(--amp-space-1)' }}>{verdict.detail}</p>
          </div>
        ) : counted && intake !== null ? (
          <p style={meta}>
            About {intake}g a day. {PROTEIN_COPY.noWeight}
          </p>
        ) : null}
      </div>
    </div>
  )
}

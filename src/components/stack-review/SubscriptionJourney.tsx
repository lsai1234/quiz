'use client'

import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import type { StackBlueprint } from '@/lib/stack-blueprint'
import type { CatalogueProduct } from '@/lib/catalogue/types'
import type { QuizAnswers, StackLevel } from '@/lib/types'
import {
  buildSubscriptionPlan,
  calculatePricing,
  allowedTakes,
  cadenceLine,
  formatGBP,
  servingsEachTime,
  takeSteps,
  type Usage,
  type SubscriptionLine,
} from '@/lib/stack-blueprint/pricing'
import { takeWords } from '@/lib/catalogue/take-words'
import { ChangePolicyChoice } from '@/components/subscription/ChangePolicyChoice'
import { describeConstraints, safetyConstraintsFrom } from '@/lib/changes/safety'
import type { ChangePolicy } from '@/lib/recharge/types'
import { TIER_META } from '@/lib/quiz-core'

const ACCENT = '#00D4FF'

const FREQ_OPTIONS: { id: NonNullable<QuizAnswers['trainingFrequency']>; label: string }[] = [
  { id: '1-2x', label: '1–2× a week' },
  { id: '3-4x', label: '3–4× a week' },
  { id: '5-6x', label: '5–6× a week' },
  { id: 'daily', label: 'Every day' },
]

function unitNoun(formats: string[]): string {
  return (formats[0] ?? '').toLowerCase().includes('powder') ? 'tub' : 'pack'
}

/** The member's answer to "what if something becomes unavailable?", plan-wide
 *  with optional per-product overrides. Held by the page so it survives closing
 *  the journey and reaches checkout. */
export interface ChangePolicySelection {
  default: ChangePolicy
  byProductId: Record<string, ChangePolicy>
}

interface Props {
  blueprint: StackBlueprint
  products: CatalogueProduct[]
  answers: QuizAnswers | null
  level: StackLevel
  usage: Record<string, Usage>
  onUsageChange: (usage: Record<string, Usage>) => void
  onTrainingFrequencyChange: (freq: NonNullable<QuizAnswers['trainingFrequency']>) => void
  changePolicy: ChangePolicySelection
  onChangePolicyChange: (selection: ChangePolicySelection) => void
  onConfirm: () => void
  onClose: () => void
}

export function SubscriptionJourney({
  blueprint, products, answers, level, usage, onUsageChange, onTrainingFrequencyChange,
  changePolicy, onChangePolicyChange, onConfirm, onClose,
}: Props) {
  const [showPerProduct, setShowPerProduct] = useState(false)
  // Render through a portal to document.body: StackReviewPage sits inside an
  // animated (transformed) wrapper, which would otherwise make `position: fixed`
  // positioned relative to that wrapper instead of the viewport.
  const [mounted, setMounted] = useState(false)
  useEffect(() => { setMounted(true) }, [])
  useEffect(() => {
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = prev }
  }, [])
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [onClose])

  const planOpts = useMemo(() => ({ usageByProductId: usage, level }), [usage, level])
  const plan = useMemo(
    () => buildSubscriptionPlan(blueprint, products, answers, undefined, planOpts),
    [blueprint, products, answers, planOpts],
  )
  const pricing = useMemo(
    () => calculatePricing(blueprint, products, answers, undefined, planOpts),
    [blueprint, products, answers, planOpts],
  )

  const hasPerWorkout = plan.some((l) => l.cadence === 'per-workout')

  // Their hard exclusions, so the swap option can promise what it will actually
  // do for them rather than a generic "closest match".
  const constraintsLabel = useMemo(() => describeConstraints(safetyConstraintsFrom(answers)), [answers])

  function setUsage(productId: string, take: number) {
    onUsageChange({ ...usage, [productId]: take })
  }

  /** Plan-wide choice. Clears per-product overrides so the answer stays honest —
   *  someone who just picked "take it off my plan" shouldn't still have swaps
   *  set on three products they can't see. */
  function setDefaultPolicy(policy: ChangePolicy) {
    onChangePolicyChange({ default: policy, byProductId: {} })
  }

  function setProductPolicy(productId: string, policy: ChangePolicy) {
    onChangePolicyChange({ ...changePolicy, byProductId: { ...changePolicy.byProductId, [productId]: policy } })
  }

  const policyFor = (productId: string): ChangePolicy =>
    changePolicy.byProductId[productId] ?? changePolicy.default

  const overriddenCount = plan.filter((l) => policyFor(l.product.id) !== changePolicy.default).length

  if (!mounted) return null

  return createPortal(
    <div className="fixed inset-0 z-50 flex flex-col" style={{ background: 'var(--color-bg)' }}>
      {/* Header */}
      <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--color-border)]">
        <div>
          <p className="text-[10px] font-bold tracking-widest uppercase" style={{ color: ACCENT, fontFamily: 'var(--font-display)' }}>
            {TIER_META[level].label} bundle · Subscribe & save up to {pricing.subscriptionDiscountPct}%
          </p>
          <h2 className="text-lg font-black" style={{ color: 'var(--color-text)', fontFamily: 'var(--font-display)' }}>
            Tune your monthly plan
          </h2>
        </div>
        <button onClick={onClose} className="text-[var(--color-muted)] text-sm font-semibold px-2 py-1">Close</button>
      </div>

      <div className="flex-1 overflow-y-auto px-5 py-5 max-w-lg mx-auto w-full space-y-5">
        <p className="text-sm text-[var(--color-muted)] leading-relaxed">
          We&apos;ve already sized everything to how you train — you don&apos;t need to do any maths.
          Just nudge anything you get through faster or slower, and we&apos;ll sort how often it ships.
        </p>

        {/* Lifestyle: training frequency (only relevant when something is taken per workout) */}
        {hasPerWorkout && (
          <div className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-2)] p-4">
            <p className="text-sm font-bold mb-1" style={{ color: 'var(--color-text)', fontFamily: 'var(--font-display)' }}>
              How often do you train?
            </p>
            <p className="text-[11px] text-[var(--color-muted)] mb-3">This sizes your pre-workout, hydration and other training-day items.</p>
            <div className="grid grid-cols-2 gap-2">
              {FREQ_OPTIONS.map((f) => {
                const active = answers?.trainingFrequency === f.id
                return (
                  <button key={f.id} onClick={() => onTrainingFrequencyChange(f.id)}
                    className="py-2.5 px-2 rounded-xl text-xs font-bold transition-all active:scale-[0.98]"
                    style={{ background: active ? ACCENT : 'var(--color-surface)', color: active ? 'var(--color-bg)' : 'var(--color-text-2)', border: '1px solid var(--color-border)' }}>
                    {f.label}
                  </button>
                )
              })}
            </div>
          </div>
        )}

        {/* How much each time, per product: the founders' steps ("1 bar", "½ scoop"), never into the red. */}
        <div className="space-y-3">
          {plan.map((line) => {
            const allowed = allowedTakes(blueprint, products, answers, line.product.id, usage)
            const current = servingsEachTime(line.product, usage[line.product.id], answers)
            return (
              <div key={line.product.id} className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
                <div className="flex items-start justify-between gap-3 mb-3">
                  <div className="min-w-0">
                    <p className="text-sm font-bold" style={{ color: 'var(--color-text)', fontFamily: 'var(--font-display)' }}>{line.product.title}</p>
                    <p className="text-[11px] text-[var(--color-muted)] mt-0.5">{cadenceLine(line)}</p>
                  </div>
                  <div className="text-right flex-shrink-0">
                    <p className="text-sm font-black" style={{ color: ACCENT, fontFamily: 'var(--font-display)' }}>{formatGBP(line.monthlyPrice)}/mo</p>
                  </div>
                </div>
                <div role="group" aria-label={`How much ${line.product.title} each time`} className="flex flex-wrap gap-2" data-take-choices>
                  {takeSteps(line.product).map((n) => {
                    const on = Math.abs(current - n) < 1e-9
                    return (
                      <button
                        key={n}
                        type="button"
                        aria-pressed={on}
                        disabled={!allowed.includes(n)}
                        onClick={() => setUsage(line.product.id, n)}
                        className="min-h-[44px] rounded-full border px-3.5 text-[13px] font-semibold transition-colors disabled:opacity-30"
                        style={{
                          borderColor: on ? ACCENT : 'var(--color-border)',
                          color: on ? 'var(--color-text)' : 'var(--color-muted)',
                          background: on ? 'rgba(0,212,255,0.12)' : 'transparent',
                        }}
                      >
                        {takeWords(line.product, n)}
                      </button>
                    )
                  })}
                </div>
                <p className="text-[11px] text-[var(--color-muted)] mt-2">Each time you take it. Change it any time in your hub.</p>
              </div>
            )
          })}
        </div>

        {/* If something becomes unavailable — decided here, before paying, not
            after. Two options, both of which resolve without them having to do
            anything when it happens. */}
        <div className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-2)] p-4">
          <p className="text-sm font-bold mb-1" style={{ color: 'var(--color-text)', fontFamily: 'var(--font-display)' }}>
            If something goes out of stock
          </p>
          <p className="text-[11px] text-[var(--color-muted)] mb-3">
            It happens occasionally. Tell us what you&apos;d rather we did, and we&apos;ll handle it
            without holding up your delivery.
          </p>

          <ChangePolicyChoice
            policy={changePolicy.default}
            onChange={setDefaultPolicy}
            monthly={pricing.subscriptionTotal}
            constraintsLabel={constraintsLabel}
          />

          <button
            type="button"
            onClick={() => setShowPerProduct((v) => !v)}
            className="text-[11px] font-semibold underline mt-3"
            style={{ color: ACCENT }}
            aria-expanded={showPerProduct}
          >
            {showPerProduct ? 'Hide per-product choices' : 'Set this per product instead'}
            {overriddenCount > 0 && !showPerProduct ? ` (${overriddenCount} set)` : ''}
          </button>

          {showPerProduct && (
            <div className="mt-3 space-y-3">
              {plan.map((line) => (
                <div key={line.product.id} className="rounded-xl border border-[var(--color-border)] p-3" style={{ background: 'var(--color-surface)' }}>
                  <p className="text-xs font-bold mb-2" style={{ color: 'var(--color-text)', fontFamily: 'var(--font-display)' }}>
                    {line.product.title}
                  </p>
                  <ChangePolicyChoice
                    policy={policyFor(line.product.id)}
                    onChange={(p) => setProductPolicy(line.product.id, p)}
                    monthly={pricing.subscriptionTotal}
                    removesMonthly={line.monthlyPrice}
                    variant="compact"
                  />
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Footer: live flat monthly + confirm */}
      <div className="border-t border-[var(--color-border)] px-5 py-4 max-w-lg mx-auto w-full" style={{ background: 'var(--color-surface)' }}>
        <div className="flex items-center justify-between mb-1">
          <span className="text-xs text-[var(--color-text-2)]">Your flat monthly</span>
          <span className="text-lg font-black" style={{ color: 'var(--color-text)', fontFamily: 'var(--font-display)' }}>{formatGBP(pricing.subscriptionTotal)}/mo</span>
        </div>
        <p className="text-[11px] text-[var(--color-muted)] mb-3">
          One predictable payment — items arrive on their own schedule. No minimum term; cancelling early settles any
          unpaid balance on what’s already been sent.
        </p>
        <button onClick={onConfirm}
          className="w-full py-3.5 rounded-2xl text-sm font-bold bg-[var(--color-accent)] text-[var(--color-bg)] active:scale-95 transition-all"
          style={{ fontFamily: 'var(--font-display)' }}>
          Looks good →
        </button>
      </div>
    </div>,
    document.body,
  )
}

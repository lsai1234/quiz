'use client'

import Link from 'next/link'
import { track } from '@/lib/analytics/events'
import { Icon } from '@/components/ui/Icon'
import { buttonClasses } from '@/components/storefront'
import { AMP_CONSULT, QUICK_QUIZ, SHOP_GOAL_BANNER, withLength } from '@/lib/entry-copy'
import { goalLandingHref } from '@/lib/goals/setup'

/**
 * The top of the shop for someone who came in on a goal (`/shop?goal=muscle`):
 * in place of the quiz banner's examples, one fixed line about their goal and
 * one button to the choice between the two quizzes (`/quiz?goal=…`), the goal
 * already picked.
 *
 * `name` is how the goal reads in a sentence ("your muscle goal"); `label` is
 * its chip ("Build muscle").
 *
 * The goal is also the shop's filter, so it shows here as a chip that clears:
 * clearing it drops the filter and the shop's usual banner comes back.
 */
export function ShopGoalBanner({ slug, name, label, consult, onClear }: { slug: string; name: string; label: string; consult: boolean; onClear: () => void }) {
  return (
    <section className="sf-qb sf-qbg" aria-labelledby="shop-goal-title" data-shop-quiz-tile data-shop-goal-banner={slug}>
      <div className="sf-wrap sf-qbg-in">
        <p className="sf-qb-eyebrow sf-qbg-eyebrow">
          <i aria-hidden />
          <span>{withLength(QUICK_QUIZ)}</span>
          {consult && <span>or {withLength(AMP_CONSULT)}</span>}
        </p>
        <h2 id="shop-goal-title" className="sf-qb-title">{SHOP_GOAL_BANNER.heading(name)}</h2>
        <p className="sf-qbg-lede">{consult ? SHOP_GOAL_BANNER.lede : SHOP_GOAL_BANNER.ledeQuizOnly}</p>
        <div className="sf-qbg-act">
          <Link
            href={goalLandingHref(slug)}
            className={`${buttonClasses('primary', 'md')} sf-qb-cta`}
            onClick={() => track('shop_quiz_tile_open', { goal: slug })}
            data-shop-goal-build
          >
            {SHOP_GOAL_BANNER.button}
            <Icon name="bolt" size={15} />
          </Link>
          <button type="button" className="sf-qbg-chip" onClick={onClear} aria-label={SHOP_GOAL_BANNER.clear(label)} data-shop-goal-clear>
            {label}
            <span aria-hidden>×</span>
          </button>
        </div>
      </div>
    </section>
  )
}

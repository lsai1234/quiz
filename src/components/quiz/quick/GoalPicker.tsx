'use client'

import type { Goal } from '@/lib/types'
import { GOALS_DATA, WELLBEING_DATA } from '@/lib/quiz-goals'
import { QUICK_COPY as C } from '@/lib/quick-quiz/copy'
import { MAX_GOALS, toggleQuickGoal } from '@/lib/quick-quiz/quiz'
import { meta, stack, strong } from '@/components/training/styles'

const GROUPS = [
  { id: 'training', label: C.training, list: GOALS_DATA },
  { id: 'everyday', label: C.everyday, list: WELLBEING_DATA },
]

/**
 * "What do you want?": up to three goals, numbered in the order they were
 * tapped. The start page and the quiz's own first screen both draw this, so
 * they can't disagree. `hidden` is the goals too few products are for.
 */
export function GoalPicker({ goals, hidden = [], onChange }: { goals: Goal[]; hidden?: readonly Goal[]; onChange: (goals: Goal[]) => void }) {
  const full = goals.length >= MAX_GOALS
  return (
    <div style={stack('var(--space-5)')} data-goal-picker>
      {GROUPS.map((g) => {
        const list = g.list.filter((x) => !hidden.includes(x.id) || goals.includes(x.id))
        if (list.length === 0) return null
        return (
          <section key={g.id} aria-labelledby={`goals-${g.id}`}>
            <h2 id={`goals-${g.id}`} style={{ ...strong, marginBottom: 'var(--space-3)' }}>
              {g.label}
            </h2>
            <ul className="flex flex-wrap" style={{ gap: 'var(--space-2)' }}>
              {list.map((x) => {
                const place = goals.indexOf(x.id)
                const on = place >= 0
                return (
                  <li key={x.id}>
                    <button type="button" aria-pressed={on} disabled={!on && full} onClick={() => onChange(toggleQuickGoal(goals, x.id))} className="quick-chip system-focus" data-goal-pick={x.id}>
                      {on && (
                        <span className="quick-chip-n" aria-label={`Number ${place + 1}`}>
                          {place + 1}
                        </span>
                      )}
                      {x.label}
                    </button>
                  </li>
                )
              })}
            </ul>
          </section>
        )
      })}
      {full && (
        <p style={meta} aria-live="polite">
          {C.three}
        </p>
      )}
    </div>
  )
}

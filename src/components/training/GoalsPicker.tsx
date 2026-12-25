'use client'

import { Input, OptionRow } from '@/components/system'
import { GOAL_COPY, TRAINING_COPY as C } from '@/lib/training/copy'
import { GOAL_NOTE_MAX, GOAL_PICKS, toggleGoal } from '@/lib/training/goal-picks'
import type { GoalPick } from '@/lib/training/types'
import { stack } from './styles'

/**
 * What they're after: as many as they like, numbered in the order they tapped
 * them. The first leads the plan. "Something else" is a few words of their own,
 * which they and their trainer read and nothing else does.
 */
export function GoalsPicker({ goals, note, onChange }: { goals: GoalPick[]; note: string; onChange: (goals: GoalPick[], note: string) => void }) {
  return (
    <div style={stack('var(--space-4)')} data-goals-picker>
      <div role="group" aria-label={C.goalsLabel} className="hub-options">
        {GOAL_PICKS.map((g) => {
          const at = goals.indexOf(g)
          return <OptionRow key={g} label={GOAL_COPY[g]} selected={at >= 0} order={at >= 0 ? at + 1 : null} onClick={() => onChange(toggleGoal(goals, g), note)} />
        })}
      </div>
      {goals.includes('other') && <Input label={C.goalOther} hint={C.goalOtherHint} maxLength={GOAL_NOTE_MAX} value={note} onChange={(e) => onChange(goals, e.target.value)} data-goal-note />}
    </div>
  )
}

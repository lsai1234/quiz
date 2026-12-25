'use client'

import { Button } from '@/components/system'
import { TRAINING_COPY as C, WEEKDAY_LONG } from '@/lib/training/copy'
import type { TrainingAction } from '@/lib/training/state'
import type { Weekday } from '@/lib/training/types'
import { meta, stack, strong } from './styles'

export interface Moved {
  id: string
  title: string
  from: Weekday
  to: Weekday
  /** It shares the day with the gym session already there. */
  both: boolean
  state: 'week' | 'always'
}

/**
 * What just moved, over the tab bar: just this week (which it already is),
 * every week, or put it back. Two gym sessions on the day are said, with the
 * two trading places one tap away.
 */
export function MoveBar({ moved: m, act, busy, onChange }: { moved: Moved; act: (a: TrainingAction) => Promise<boolean>; busy: string | null; onChange: (m: Moved | null) => void }) {
  const waiting = busy !== null
  const back = () => act({ action: 'move', sessionId: m.id, day: m.from, scope: 'week', both: m.both })
  return (
    <div className="hub-move-bar" role="status" data-move-bar={m.state}>
      <div className="hub-move-bar-in" style={stack('var(--space-3)')}>
        <div>
          <p style={strong}>{C.movedTo(m.title, WEEKDAY_LONG[m.to])}</p>
          {m.state === 'always' && <p style={meta}>{C.everyWeekSet(WEEKDAY_LONG[m.to])}</p>}
          {m.state === 'week' && m.both && <p style={meta}>{C.twoToday}</p>}
        </div>
        <div className="flex flex-wrap items-center" style={{ gap: 'var(--space-2)' }}>
          {m.state === 'always' ? (
            <Button variant="secondary" size="sm" onClick={() => onChange(null)} data-move-close>
              {C.ok}
            </Button>
          ) : (
            <>
              <Button variant="secondary" size="sm" disabled={waiting} onClick={() => onChange(null)} data-move-week>
                {C.justThisWeek}
              </Button>
              <Button variant="secondary" size="sm" disabled={waiting} onClick={async () => (await act({ action: 'move', sessionId: m.id, day: m.to, scope: 'always', both: m.both })) && onChange({ ...m, state: 'always' })} data-move-always>
                {C.everyWeek}
              </Button>
              {m.both && (
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={waiting}
                  onClick={async () => {
                    if ((await back()) && (await act({ action: 'move', sessionId: m.id, day: m.to, scope: 'week' }))) onChange({ ...m, both: false })
                  }}
                  data-move-trade
                >
                  {C.tradePlaces}
                </Button>
              )}
              <Button variant="ghost" size="sm" disabled={waiting} onClick={async () => (await back()) && onChange(null)} data-move-undo>
                {C.undo}
              </Button>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

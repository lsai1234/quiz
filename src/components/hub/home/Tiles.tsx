'use client'

import { useState } from 'react'
import { Button, Card } from '@/components/system'
import { Icon } from '@/components/ui/Icon'
import { HUB_COPY as C } from '@/lib/hub/copy'
import type { HubHome } from '@/lib/hub/home-types'
import { body, eyebrow, meta, strong } from './ui'

/** Today's tip, one at a time, with the rest a tap away. */
export function TipsTile({ tips }: { tips: HubHome['tips'] }) {
  const [i, setI] = useState(0)
  const tip = tips[i]
  if (!tip) return null
  return (
    <div data-tile="tips" className="h-full">
      <Card padding="normal">
        <div className="flex flex-col" style={{ gap: 'var(--space-2)' }}>
          <div className="flex items-center justify-between" style={{ gap: 'var(--space-2)' }}>
            <div className="flex items-center" style={{ gap: 'var(--space-2)', color: 'var(--accent)' }}>
              <Icon name="bolt" size={14} />
              <p style={{ ...eyebrow, color: 'inherit' }}>{C.tipsTitle}</p>
            </div>
            <div className="flex items-center" style={{ gap: 'var(--space-1)' }}>
              <Button variant="ghost" size="sm" icon="chevron-left" aria-label="Previous tip" disabled={i === 0} onClick={() => setI((x) => Math.max(0, x - 1))} />
              <span style={{ ...meta, fontVariantNumeric: 'tabular-nums' }}>{`${i + 1}/${tips.length}`}</span>
              <Button
                variant="ghost"
                size="sm"
                icon="chevron-right"
                aria-label="Next tip"
                disabled={i === tips.length - 1}
                onClick={() => setI((x) => Math.min(tips.length - 1, x + 1))}
              />
            </div>
          </div>
          <p style={{ ...strong, fontSize: 'var(--text-lead)', fontFamily: 'var(--font-display)' }} aria-live="polite">
            {tip.title}
          </p>
          <p style={body}>{tip.text}</p>
        </div>
      </Card>
    </div>
  )
}

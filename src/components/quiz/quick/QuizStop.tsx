'use client'

import type { Ref } from 'react'
import Link from 'next/link'
import { BackStep } from '@/hooks/useBackStep'
import { Button } from '@/components/system'
import { body, stack, strong } from '@/components/training/styles'
import type { StopReason } from '@/lib/consult/circuit'
import { QUICK_COPY as C, QUICK_STOP } from '@/lib/quick-quiz/copy'
import { Foot, Frame, Title } from './Frame'

/** Where either quiz ends without a box: why, who to ask instead, and a way to change the answer. */
export function QuizStop({ reason, onChange, innerRef }: { reason: StopReason; onChange: () => void; innerRef?: Ref<HTMLHeadingElement> }) {
  const words = QUICK_STOP[reason]
  return (
    <Frame>
      <BackStep onBack={onChange} />
      <div style={{ ...stack('var(--space-4)'), flex: 1 }} data-quiz-stop={reason}>
        <Title innerRef={innerRef}>{words.title}</Title>
        <p style={{ ...body, fontSize: 'var(--text-lead)' }}>{words.body}</p>
        <p style={{ ...strong, fontSize: 'var(--text-lead)' }}>{words.who}</p>
      </div>
      <Foot>
        <Button variant="secondary" size="lg" fullWidth onClick={onChange}>
          {C.change}
        </Button>
        {reason === 'declined' && (
          <p style={{ ...body, textAlign: 'center' }}>
            <Link href="/shop" className="underline system-focus">
              {C.shop}
            </Link>
          </p>
        )}
      </Foot>
    </Frame>
  )
}

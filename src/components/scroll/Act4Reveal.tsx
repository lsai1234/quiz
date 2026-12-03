'use client'

import { useEffect, useRef, useState } from 'react'
import { StackReviewPage } from '@/components/stack-review/StackReviewPage'
import { SceneRail, SCENE_RAIL_RESERVE } from '@/components/stack-review/SceneRail'
import { StackEmailGate } from '@/components/stack-review/StackEmailGate'
import { getQuizArmState } from '@/lib/experiments/client'
import { parseEmailGateGroup, type EmailGateGroup } from '@/lib/experiments/email-gate'
import { testViewOpen } from '@/lib/samples/domain'
import { emailGiven } from '@/lib/stack-emails/client'
import { funnel } from '@/lib/analytics/quiz'

interface Props {
  reducedMotion: boolean
}

/**
 * Act 4, the results page: the You · Stack · Plan bar and the light page the
 * scenes sit on.
 *
 * The scenes themselves are all rendered by StackReviewPage, the You scene
 * included, because the You scene lists the stack on screen (the depth chosen,
 * swaps and add-ons included) and that is worked out there. Nothing here waits
 * for an AI identity any more: the page renders whenever there is a stack.
 *
 * The email test (`lib/experiments/email-gate.ts`) sits in front of it: a
 * visitor in the asked group gives their email first, and the page mounts only
 * once they're through, so "saw their stack" means they did. The group is
 * decided once, when the results first appear. A visit whose group isn't known
 * yet then (only a reload straight onto the results, before the config has
 * answered) sees its stack straight away and is left out of the test, rather
 * than wait, or be shown a stack that's then taken away.
 */
export function Act4Reveal({ reducedMotion }: Props) {
  // A founders' test view (Settings → Test views) previews either group with
  // `?emailGate=`, whether the test is on or off. Nothing is stored or counted.
  const [preview] = useState<EmailGateGroup | null>(() =>
    typeof window !== 'undefined' && testViewOpen() ? parseEmailGateGroup(new URLSearchParams(window.location.search).get('emailGate')) : null,
  )
  const [group] = useState<EmailGateGroup | null>(() => {
    if (preview) return preview
    const arm = getQuizArmState()
    return arm.resolved ? arm.emailGate : null
  })
  const [given, setGiven] = useState(() => (typeof window === 'undefined' || preview ? false : emailGiven()))

  // The point the stack would show, in either group: once a visit.
  const logged = useRef(false)
  useEffect(() => {
    if (logged.current || !group || preview) return
    logged.current = true
    funnel.stackGate(group)
  }, [group, preview])

  const asked = group === 'asked' && !given

  return (
    /*
      The top padding is the space the You · Stack · Plan bar takes, so the
      first card starts below the bar rather than under it. The bottom space
      for the sticky checkout bar is inside the dark Stack panel
      (StackReviewPage), so the page ends on dark rather than a light strip.
    */
    <div
      data-reveal-shell
      className="bg-[#F5F5F0] min-h-screen"
      style={{ paddingTop: asked ? undefined : SCENE_RAIL_RESERVE }}
    >
      {asked ? (
        <StackEmailGate preview={preview !== null} onDone={() => setGiven(true)} />
      ) : (
        <>
          {/* Pinned wayfinding: You · Stack · Plan */}
          <SceneRail />
          <StackReviewPage reducedMotion={reducedMotion} />
        </>
      )}
    </div>
  )
}

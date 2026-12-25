import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { ScrollExperience } from '@/components/scroll/ScrollExperience'
import { GOAL_LANDING } from '@/lib/entry-copy'
import { goalLandingData } from '@/lib/goals/landing'
import { goalLabelOf, goalSetupFor } from '@/lib/goals/setup'

/**
 * A goal's own screen. The public address is `/quiz?goal={slug}` (what the
 * ads link to); `proxy.ts` rewrites a known goal to here, so `/quiz` itself
 * stays a static page. Rendered per request, so a feature switched off in the
 * Founders Hub disappears from these screens straight away.
 */
export const dynamic = 'force-dynamic'

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const setup = goalSetupFor((await params).slug)
  if (!setup) return {}
  return {
    title: `CHRGD | ${GOAL_LANDING.heading(goalLabelOf(setup))}`,
    description: 'Tell us what you want and we’ll put a box together, in about a minute.',
    alternates: { canonical: `/quiz?goal=${setup.slug}` },
  }
}

export default async function GoalPage({ params }: { params: Promise<{ slug: string }> }) {
  const setup = goalSetupFor((await params).slug)
  if (!setup) notFound()
  return <ScrollExperience landing={await goalLandingData(setup)} />
}

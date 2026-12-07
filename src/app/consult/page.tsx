import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { ScrollExperience } from '@/components/scroll/ScrollExperience'
import { goalSetupFor } from '@/lib/goals/setup'

/**
 * The Amp Consult, straight away: what the ads link to (`/consult`,
 * `/consult?goal=sleep`). No chooser and no hero; always the pattern-led
 * consult, with the link's goal ticked. With the consult switched off in the
 * Founders Hub (Consult rollout: off) it goes to the quiz instead, keeping
 * the link's tags. `?review=1` ("Change my answers") still goes to the
 * founders' preview at /quizv2, as before.
 */
export const metadata: Metadata = {
  title: 'CHRGD | The Amp Consult',
  description: 'Not sure where to start? Amp works it out from your week.',
  alternates: { canonical: '/consult' },
}

export const dynamic = 'force-dynamic'

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams
  if (params.review) redirect('/quizv2?review=1')
  const { getConsultRollout } = await import('@/lib/portal/store')
  if ((await getConsultRollout()).mode === 'off') {
    const keep = new URLSearchParams()
    for (const [k, v] of Object.entries(params)) if (typeof v === 'string' && k !== 'goal') keep.set(k, v)
    const rest = keep.toString()
    redirect(`/quiz${rest ? `?${rest}` : ''}`)
  }
  const goal = goalSetupFor(typeof params.goal === 'string' ? params.goal : null)
  return <ScrollExperience consultEntry={{ goal: goal?.consult ?? null }} />
}

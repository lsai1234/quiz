import type { Metadata } from 'next'
import { ScrollExperience } from '@/components/scroll/ScrollExperience'
import type { HeroOffer } from '@/lib/experiments/consult'
import { thinGoals } from '@/lib/quick-quiz/quiz'
import { ALL_GOALS, type Goal } from '@/lib/types'

/**
 * The quiz. It lived at `/` until the shop took the main address; links that
 * still arrive there carrying a quiz's own parameters (`?ref=`, `?then=hub`,
 * a test view) are sent on here by `proxy.ts`.
 *
 * Kept static and refreshed every five minutes: which goals have enough in
 * stock, and whether the Amp Consult is offered, are worked out here so the
 * page never moves once it's on screen.
 */
export const metadata: Metadata = {
  title: 'CHRGD | Build your box',
  description: 'Tell us what you want and we’ll put a box together, in about a minute.',
  alternates: { canonical: '/quiz' },
}

export const revalidate = 300

async function start(): Promise<{ hiddenGoals: Goal[]; startOffer: HeroOffer }> {
  try {
    const [{ getResolvedCatalogue }, { getConsultRollout }] = await Promise.all([import('@/lib/catalogue/resolve'), import('@/lib/portal/store')])
    const [{ products }, rollout] = await Promise.all([getResolvedCatalogue(), getConsultRollout()])
    return {
      hiddenGoals: thinGoals(ALL_GOALS, products),
      startOffer: rollout.mode === 'option' ? 'both' : rollout.mode === 'all' ? 'consult-only' : 'quiz-only',
    }
  } catch {
    return { hiddenGoals: [], startOffer: 'quiz-only' }
  }
}

export default async function Quiz() {
  return <ScrollExperience {...(await start())} />
}

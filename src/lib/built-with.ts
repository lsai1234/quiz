import { useQuizStore } from '@/lib/store'
import type { BuiltWith } from '@/lib/attribution'

/**
 * Which quiz built the stack on the results page, for the order's `built`
 * (`lib/attribution`): the Amp Consult leaves its exclusions in the store, the
 * quick quiz (either version) doesn't. Only the results page's checkouts ask.
 */
export function builtWithNow(): BuiltWith {
  return useQuizStore.getState().consultExclusions !== null ? 'amp-consult' : 'quick-quiz'
}

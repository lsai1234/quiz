/** The first time in the hub: its words, for the review pack. */
import type { ReviewRow } from '@/lib/consult/review-pack'
import { copyRows } from '@/lib/consult/copy-rows'
import { WELCOME_COPY } from './welcome-copy'

export function welcomeCopyRows(): ReviewRow[] {
  return copyRows(
    'First time in the hub: wording',
    'My Hub → /myhub/welcome, the first time in (after an order, a plan or joining the hub), around the training setup; and the card on Today until there’s a week',
    WELCOME_COPY,
    {},
  )
}

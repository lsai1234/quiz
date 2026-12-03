/** "Set up your hub": its words, for the review pack. */
import type { ReviewRow } from '@/lib/consult/review-pack'
import { copyRows } from '@/lib/consult/copy-rows'
import { WELCOME_COPY } from './welcome-copy'

export function welcomeCopyRows(): ReviewRow[] {
  return copyRows(
    '"Set up your hub" wording',
    'My Hub → /myhub/welcome, the first time in (after an order, a plan or joining the hub), and the card on the hub’s home until it’s done. "[Name]" stands for the trainer’s name set in Settings',
    WELCOME_COPY,
    {
      stepOf: [2, 4],
      stepValue: [2, 4, 'Your week'],
      helloTitle: ['Alex'],
      itemTrainer: ['[Name]'],
      itemTrainerLine: ['[Name]'],
      trainerTitle: ['[Name]'],
      trainerChecking: ['[Name]'],
      trainerHow1: ['[Name]'],
      trainerHow3: ['[Name]'],
      doneCell: [4],
      placeTrainerLine: ['[Name]'],
    },
  )
}

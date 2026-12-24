/** The member hub on its own: its words, for the review pack. */
import type { ReviewRow } from '@/lib/consult/review-pack'
import { copyRows } from '@/lib/consult/copy-rows'
import { HUB_PLAN_COPY } from './copy'
import { HUB_SHOW_COPY } from './showcase'

export function hubPlanCopyRows(): ReviewRow[] {
  return [...copyRows(
    'Member hub on its own wording',
    'The join form on the hub’s page (/shop/hub), the quiz after joining, the membership card in My Hub, and its three emails. "[Name]" stands for the trainer’s name set in Settings',
    HUB_PLAN_COPY,
    {
      amount: [10],
      includeTrainer: ['[Name]'],
      includeTrainerChecks: ['[Name]'],
      cta: [10],
      signedInAs: ['alex@example.com'],
      freeDays: ['14 February'],
      cardActive: [10, '14 February'],
      cardActiveNoDate: [10],
      cardFreeDays: ['14 February'],
      cardCancelling: ['14 February'],
      confirmBody: ['14 February'],
      joinOffer: [10],
      welcomeIntro: ['Alex'],
      welcomeTerms: [10, '14 February'],
      welcomeTermsFree: [10, '14 February'],
      movedIntro: [10, '14 May'],
      cancelledIntro: ['14 February'],
      refundedIntro: [10],
    },
  ), ...copyRows(
    'Member hub preview wording',
    'The shop’s member hub tile and the hub’s page (/shop/hub). "[Name]" stands for the trainer’s name set in Settings',
    HUB_SHOW_COPY,
    {
      explain: [true, true],
      tileOwn: ['£10'],
      minutes: [45],
      wasNow: ['£23.99', '£22.55'],
      trainChecked: ['[Name]'],
      ownTitle: ['£10'],
      ownCta: ['£10'],
      perkTryNew: [25],
      perkGifts: [[3, 6]],
      weekLine: [3, 45],
      dayDone: [2, 4],
      replies: ['[Name]', 72],
      sessionMinutes: [45],
      sessionFacts: [6, 45],
      swapLabel: ['Goblet squat'],
      swapped: ['Goblet squat', 'Leg press'],
      setLabel: [1, 3, 'Goblet squat'],
      setsDone: [4, 18],
      realPlanChecked: ['[Name]'],
      trainerTitle: ['[Name]'],
      trainerFacts: ['[Name]'],
      trainerBody: ['[Name]'],
    },
  )]
}

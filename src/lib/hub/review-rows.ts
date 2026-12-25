/** The member hub's own words: rows for the review pack. */
import type { ReviewRow } from '@/lib/consult/review-pack'
import { copyRows } from '@/lib/consult/copy-rows'
import { SIGN_IN_COPY } from '@/lib/auth/copy'
import { HUB_COPY } from './copy'

const line = '15% off and free UK delivery'

export function hubCopyRows(): ReviewRow[] {
  return [...copyRows('Signing in wording', 'My Hub’s sign-in page, the order confirmation and the monthly checkout', SIGN_IN_COPY, { openLine: ['a•••@example.com'], codeSent: ['a•••@example.com'] }), ...copyRows('Member hub wording', 'My Hub (/myhub), the order confirmation and the hub emails', HUB_COPY, {
      trackingNumber: ['AB123456789GB'],
      hello: [9, 'Alex'],
      weekSoFar: [3, 6],
      sessionWhen: ['6pm', 45],
      sessionFirst: ['Barbell back squat'],
      sessionLast: ['80 kg for 8'],
      sessionLastTry: ['80 kg for 8', '82.5 kg'],
      restNext: ['Upper body', 'Monday'],
      rowTrainer: ['[Name]', 1],
      rowNextBox: ['Monday 25 January'],
      rowNextBoxLine: [3],
      rowDeal: ['Creatine'],
      signedInAs: ['alex@example.com'],
      billingLine: ['£55.97'],
    readyLine: ['a•••@example.com'],
    nextExtras: [2],
    daysLeft: [12],
    firstBox: ['Monday 25 January'],
    emailSubject: ['Alex'],
    greeting: [8, 'Alex'],
    memberFor: [63],
    todayNext: ['7:30am', 'Plant Protein'],
    todayProgress: [1, 3],
    todayMove: ['Plant Protein'],
    todayHideName: ['Plant Protein'],
    todayShowName: ['Plant Protein'],
    todayRemove: ['2 litres of water'],
    todayMineTick: ['2 litres of water'],
    todayMineUntick: ['2 litres of water'],
    todayTick: ['Plant Protein'],
    todayUntick: ['Plant Protein'],
    dealsOpen: [2],
    dealsNext: ['Creatine', line, 5],
    dealsBest: ['Creatine', line, 29.74],
    dealsOpensIn: ['Creatine', 5],
    trainingNext: ['Full body A', 'Wednesday'],
    trainingDone: [2, 3],
    checkInNext: ['20 November'],
    checkInHistory: [3],
    orderLine: ['CHRGD-9RMH597P', '6 Nov 2026', 55.37],
    linkSent: ['alex@example.com'],
    linkDone: [1],
    codeEmailIntro: ['482913'],
    confirmEmailIntro: ['482913'],
    confirmBody: ['alex@example.com'],
  })]
}

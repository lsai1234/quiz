/** "Your day" rows for the review pack (`docs/consult-review-pack.csv`). */
import type { ReviewRow } from '@/lib/consult/review-pack'
import { ROUTINE_COPY } from './copy'
import { WEEK_COPY } from './week-copy'

export function routineCopyRows(): ReviewRow[] {
  const where = 'Results page: "Your day" in the box; the stack guide; calendar reminders'
  const c = ROUTINE_COPY
  return [
    ['Routine wording', where, c.heading, 'Heading'],
    ['Routine wording', where, c.sub, 'Under the heading, with their own day (the consult)'],
    ['Routine wording', where, c.subAssumed, 'Under the heading, on the stated day (the original quiz)'],
    ...Object.entries(c.moment).map(([anchor, words]): ReviewRow => ['Routine wording', where, words, `A product's moment, from its "Best taken" setting (${anchor}). Never a reason`]),
    ['Routine wording', where, c.everyDay, 'How often'],
    ['Routine wording', where, c.mostDays, 'How often'],
    ['Routine wording', where, c.trainingDays, 'How often'],
    ['Routine wording', where, c.trainingDaysCount(3), 'How often. Example'],
    ['Routine wording', where, c.trainingWeekdays('Mon, Wed, Fri'), 'How often, from the days they train. Example'],
    ['Routine wording', where, c.whenYouChoose, 'How often'],
    ['Routine wording', where, c.servings(0.5), 'How much, from their usage setting'],
    ['Routine wording', where, c.servings(1), 'How much'],
    ['Routine wording', where, c.servings(2), 'How much'],
    ['Routine wording', where, c.noTimeTraining, 'A group with no time on the clock'],
    ['Routine wording', where, c.labelFirst, 'Under the list'],
  ]
}

/** "Your times through the week" rows: the choice, and the notes under the fields. */
export function weekCopyRows(): ReviewRow[] {
  const where = 'Member hub: "Your day" (Set your day, and Set up your hub)'
  const c = WEEK_COPY
  const r = (words: string, note: string): ReviewRow => ['Your week', where, words, note]
  return [
    r(c.patternLabel, 'The choice above the times'),
    ...Object.entries(c.pattern).map(([k, p]) => r(`${p.label} / ${p.sub}`, `A choice (${k})`)),
    r(c.weekdays, 'Weekends are different: the first set of times'),
    r(c.weekend, 'Weekends are different: the second set'),
    r(`${c.up} / ${c.bed}`, 'Day by day: the columns'),
    r(c.upOn('Monday'), 'Day by day: a time’s spoken name. Example'),
    r(c.shortEveryNight('6½ hours'), 'Under the times, when every night is under 7 hours between bed and getting up. Example. A common sleep guideline: please sign off'),
    r(c.shortSomeNights('Friday and Saturday', 2, '6 hours', true), 'Under the times, when some nights are under 7 hours. Example. Please sign off'),
    r(c.bigSwing('3 hours'), 'Under the times, when bed or getting up moves 2 hours or more across the week. Example. Please sign off'),
    ['Your week', 'Stack guide: under "Your day"', c.guideVaries, 'When their times aren’t the same every day'],
  ]
}

/**
 * The words around their times through the week ("Your day" in the hub and in
 * "Set up your hub"). Scripted, one file, in the review pack (`weekCopyRows`).
 *
 * The notes say what their own times add up to, and one common sleep
 * guideline. Nothing about any product, and nothing a product does: a product's
 * time is only ever placed on the day they give.
 */
export const WEEK_COPY = {
  /* ── The choice ── */
  patternLabel: 'Your times through the week',
  pattern: {
    same: { label: 'Same', sub: 'every day' },
    weekend: { label: 'Weekends', sub: 'are different' },
    each: { label: 'Day by day', sub: 'set each one' },
  },
  weekdays: 'Monday to Friday',
  weekend: 'Saturday and Sunday',
  up: 'Up',
  bed: 'Bed',
  upOn: (day: string) => `${day}: you get up at`,
  bedOn: (day: string) => `${day}: you go to bed at`,
  /** Day names, Monday first: a row's label, and "On Sunday night". */
  day: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
  dayShort: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
  night: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
  /** The strip's rows. */
  rowWeekdays: 'Mon–Fri',
  rowWeekend: 'Sat–Sun',

  /* ── The notes under the fields ── */
  shortEveryNight: (hours: string) =>
    `That leaves ${hours} between going to bed and getting up. Most adults need 7 to 9 hours’ sleep a night, so an earlier night or a later start may suit you better.`,
  shortSomeNights: (nights: string, count: number, hours: string, varied: boolean) =>
    `On ${nights} night${count === 1 ? '' : 's'}, that leaves ${varied ? 'as little as ' : ''}${hours} between going to bed and getting up. Most adults need 7 to 9 hours’ sleep a night.`,
  bigSwing: (hours: string) =>
    `Your times move by up to ${hours} across the week. Getting up and going to bed at about the same time every day, weekends included, is one of the most common sleep tips.`,

  /* ── Elsewhere ── */
  /** The stack guide, under "Your day", when their times aren't the same every day. */
  guideVaries: 'Times shown are for a weekday. On days you get up or go to bed at another time, your hub’s Today card moves them to fit.',
}

/** The training plan's coaching tools: their words, for the review pack. */
import type { ReviewRow } from '@/lib/consult/review-pack'
import { copyRows } from '@/lib/consult/copy-rows'
import { COACHING_COPY } from './coaching-copy'
import { TRAINING_EMAIL_COPY } from './email-copy'
import { MUSCLE_LABEL, PROGRAMME_COPY } from './programme-copy'
import { AIM_COPY, BASE_COPY, DISTANCE_COPY, EFFORT_COPY, RUN_COPY, RUN_KIND_COPY, RUN_WEEK_COPY } from './run-copy'

export function coachingCopyRows(): ReviewRow[] {
  return copyRows(
    'Training plan coaching tools wording',
    'My Hub: workout mode, the week (busy and away, a lighter session, the live calendar, meeting the trainer, easing back in), the Today card. "[Name]" stands for the trainer’s name set in Settings',
    COACHING_COPY,
    {
      startToday: ['Full body A'],
      place: [1, 6],
      setsDone: [4],
      rangeSeconds: [30, 45],
      setsLabel: ['Goblet squat'],
      kgFor: [2],
      repsFor: [2],
      secondsFor: [2],
      tick: [2],
      yourNote: ['Seat at 4'],
      doneRest: ['2:30'],
      setOf: [2, 3],
      targetWeight: [20, 8],
      targetReps: [8, 10],
      targetSeconds: [30],
      next: ['Goblet squat'],
      askSet: ['[Name]'],
      tipFrom: ['[Name]'],
      firstNote: ['[Name]'],
      finishBody: [12],
      best: ['Goblet squat', '24 kg × 8'],
      todaySession: ['6pm', 'Full body A', 45],
      changedBy: ['[Name]'],
      changedWhy: ['Fewer sets while your knee settles.'],
      metTitle: ['[Name]'],
      metLine: ['[Name]'],
      metFirst: ['Wednesday', '6pm'],
      metFirstNoTime: ['Wednesday'],
    },
  )
}

export function trainingEmailCopyRows(): ReviewRow[] {
  return copyRows(
    'Training emails wording',
    'Opt-in emails from the training plan: the switch on the week, the training-day email, the one-off recap after the first week, and the stop link’s page. "[Name]" stands for the trainer’s name set in Settings',
    TRAINING_EMAIL_COPY,
    {
      daySubject: ['Full body A'],
      dayPreheader: ['Full body A', 45],
      dayHeading: ['Full body A'],
      dayIntro: ['Alex'],
      dayAt: ['Full body A', '6pm', 45],
      dayNoTime: ['Full body A', 45],
      dayAlso: ['Yoga class', 60],
      recapIntro: ['Alex', '2 November'],
      recapDone: [3],
      recapWentUp: ['Goblet squat', '20 kg × 8', '22 kg × 8'],
      recapHeaviest: ['Romanian deadlift', '40 kg × 8'],
      recapChecked: ['[Name]'],
      recapChecking: ['[Name]'],
      recapAsk: ['[Name]'],
      recapNext: ['Full body B', 'Wednesday'],
      recapNextAt: ['Full body B', 'Wednesday', '6pm'],
    },
  )
}

export function programmeCopyRows(): ReviewRow[] {
  const where = 'My Hub (/myhub/training and /myhub/training/progress), behind Settings → Training plan → Programmes and goals. "[Name]" stands for the trainer’s name set in Settings'
  return [
    ...copyRows('Programmes and goals wording', where, PROGRAMME_COPY, {
      programmeStart: [8],
      programmeChecked: ['[Name]'],
      programmeWeek: [4, 8],
      compareLine: ['Goblet squat', '16 kg × 8', '22 kg × 8'],
      goalDone: ['3 March'],
      milestoneOn: ['3 March'],
      missedTitle: ['Tuesday'],
      missedMove: ['Full body A', 'Thursday'],
      missedNoRoom: ['Full body A'],
      movedFrom: ['Tuesday'],
      rampLine: ['Goblet squat'],
      sessions: [9],
      bestsCount: [3],
      workedSets: [6],
      liveLine: ['[Name]'],
      liveWhen: ['Tuesday 2 December', '7pm', 60],
      liveRecordingUntil: ['2 March'],
    }),
    ...copyRows('Programmes and goals wording: milestones', where, PROGRAMME_COPY.milestone, { liftAt: ['Goblet squat', 24], runs: [5], weeks3: [4] }),
    ...copyRows('Programmes and goals wording: muscles', where, MUSCLE_LABEL, {}),
  ]
}

/** The running plan: the goal, each kind of run and how it should feel, the weeks, logging and race day. */
export function runCopyRows(): ReviewRow[] {
  const where = 'My Hub (/myhub/training, its progress page, and setting up the hub), with the training plan. "[Name]" stands for the trainer’s name set in Settings'
  const s = 'Running plan wording'
  return [
    ...copyRows(s, where, RUN_COPY, {
      daysHint: ['Monday, Wednesday and Friday'],
      daysCount: [3],
      easyOnly: [['knees']],
      usualLength: [12, 'half marathon'],
      carriesOn: [6, 14],
      lengthTo: [14, 'Sunday 11 April'],
      longestAt: ['20 km', '22 Mar'],
      predicted: ['1:54:30', 'half marathon'],
      suggestShorter: ['a 10K'],
      checked: ['[Name]'],
      goalLine: ['Half marathon', '1:55:00'],
      weekOf: [6, 14],
      startsOn: ['Monday 4 January'],
      onDay: ['Sunday 11 April'],
      onDayNoRace: ['Sunday 28 March', 'Half marathon'],
      thisWeek: [3, '24 km'],
      weekRow: [6, '8 Feb'],
      weekKm: ['24 km'],
      weekLong: ['14 km'],
      finishedTitle: ['Half marathon'],
      finishedOn: ['Sunday 11 April', '1:54:12'],
      perKm: ['5:05 to 5:20'],
      logged: ['8 km', '45:20', '5:40'],
      progressRuns: [9],
      chartRow: ['22 km', '24 km'],
      milestoneKm: [15],
      calendarRace: ['Half marathon'],
      calendarOwn: ['Half marathon'],
      changedSet: ['Half marathon in 1:55:00'],
      upTo: ['Go further', '10 km'],
      rolls: ['tomorrow'],
      starts: ['Tuesday'],
      nowTimed: [5],
      nowTimedWas: ['27:10'],
      changedEdit: ['Half marathon in 1:50:00'],
    }),
    [s, where, RUN_COPY.problem['too-soon'](14, 'marathon', 'Sunday 11 April'), 'Race day too close to build up to. Example'],
    ...(['too-far', 'time', 'recent', 'days'] as const).map((k): ReviewRow => [s, where, RUN_COPY.problem[k], `Problem: ${k}`]),
    ...Object.values(DISTANCE_COPY).map((d): ReviewRow => [s, where, d.label, 'Distance']),
    ...Object.values(AIM_COPY).map((a): ReviewRow => [s, where, `${a.label}: ${a.sub}`, 'How they want to run']),
    ...Object.values(BASE_COPY).map((b): ReviewRow => [s, where, `${b.label}: ${b.sub}`, 'How far they can run now']),
    ...Object.values(RUN_KIND_COPY).flatMap((k): ReviewRow[] => [
      [s, where, `${k.title}: ${k.line}`, 'Kind of run'],
      ...k.tips.map((t): ReviewRow => [s, where, t, `Tip: ${k.title}`]),
    ]),
    ...Object.values(RUN_WEEK_COPY).map((w): ReviewRow => [s, where, `${w.label}: ${w.line}`, 'Kind of week']),
    [s, where, Object.values(EFFORT_COPY).join(', '), 'Efforts, in a run’s steps'],
  ]
}

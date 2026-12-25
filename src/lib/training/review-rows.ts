/**
 * The training plan: rows for the review pack (`docs/consult-review-pack.csv`).
 * Two sections: the wording of the screens (readiness check and safety lines
 * first), and the whole exercise and activity library, for the qualified
 * coach to review before the plan is switched on.
 */
import type { ReviewRow } from '@/lib/consult/review-pack'
import {
  ACTIVITY_LABEL,
  AREA_COPY,
  EQUIPMENT_COPY,
  EXPERIENCE_COPY,
  WARMUP_DOSE,
  GOAL_COPY,
  INTENSITY_COPY,
  MUSCLE_COPY,
  SPLIT_COPY,
  TEMPLATE_COPY,
  TRAINING_COPY as C,
  areasPhrase,
} from './copy'
import { ACTIVITIES, EXERCISES } from './library'

export function trainingCopyRows(): ReviewRow[] {
  const at = 'Training plan: /myhub/training'
  const s = 'Training wording'
  const ex = 'Example'
  const rows: ReviewRow[] = [
    // Health-adjacent first: the readiness check and the safety lines.
    [s, `${at}, readiness check`, C.readyTitle, 'Heading, before the first plan'],
    [s, `${at}, readiness check`, C.readyBody, 'Under the heading'],
    ...C.readyQuestions.map((q, i): ReviewRow => [s, `${at}, readiness check`, q, `Question ${i + 1} of 7 (after PAR-Q+), yes or no. Answers never leave the page`]),
    [s, `${at}, readiness check`, C.readyPrivacy, 'Under the questions'],
    [s, `${at}, readiness check`, C.gpTitle, 'Any yes'],
    [s, `${at}, readiness check`, C.gpBody, 'Any yes'],
    [s, `${at}, readiness check`, C.gpNothingSaved, 'Any yes'],
    [s, `${at}, readiness check`, C.gpCleared, 'Button, any yes: their GP has cleared them'],
    [s, `${at}, every session`, C.notMedical, 'On every session and the week'],
    [s, `${at}, every session`, C.workingAround(areasPhrase(['knees', 'lower-back'])), `When they work around an area. ${ex}`],
    [s, `${at}, setup`, C.avoidHint, 'Under "Anything to work around?"'],
    [s, `${at}, an activity`, C.activityLoads(areasPhrase(['knees'])), `An activity they chose that loads an area they work around. ${ex}`],
    [s, `${at}, a session`, C.progressionTip, 'Under the exercises'],
    // The rest of the screens.
    [s, at, C.noAccessTitle, 'No order in the last 90 days, no plan'],
    [s, at, C.noAccessBody, 'No order in the last 90 days, no plan'],
    [s, at, C.offTitle, 'While switched off'],
    [s, at, C.offBody, 'While switched off'],
    [s, at, C.openUntil('3 February'), `One-off order. ${ex}`],
    [s, at, C.openMonthly, 'Monthly plan'],
    [s, `${at}, setup`, C.needMore([C.needEquipment, C.needExperience]), 'Above the button, while something is missing'],
    [s, `${at}, the week`, C.beforeYouStarted, 'On a day before the plan was built, that week only'],
    [s, `${at}, setup`, C.daysHint, 'Training days'],
    ...Object.values(GOAL_COPY).map((g): ReviewRow => [s, `${at}, setup`, g, 'What are you after?']),
    ...([C.goalsTitle, C.goalsBody, C.goalsNone, C.goalOther, C.goalOtherHint, C.weekTitle, C.weekBody, C.yourWeek, C.planBody, C.planCta, C.editSuggested, C.goalsHead, C.goalsChange, C.goalsChangeLine, C.goalsRunNext, C.goalsRunOut] as const).map((t): ReviewRow => [s, `${at}, setup`, t, 'The four setup screens, and “Your goals” after']),
    [s, `${at}, setup`, C.healthLine, 'Under their week, before “That’s my plan”'],
    ...Object.values(SPLIT_COPY).map((f): ReviewRow => [s, `${at}, setup`, `${f.label}: ${f.sub}`, 'Split option']),
    ...Object.values(EQUIPMENT_COPY).map((f): ReviewRow => [s, `${at}, setup`, `${f.label}: ${f.sub}`, 'Kit option']),
    ...Object.values(EXPERIENCE_COPY).map((f): ReviewRow => [s, `${at}, setup`, `${f.label}: ${f.sub}`, 'Experience option']),
    [s, `${at}, setup`, Object.values(AREA_COPY).join(', '), 'Areas to work around'],
    [s, `${at}, the week`, C.builtWithAi, 'When AI built the training sessions'],
    [s, `${at}, the week`, C.builtWithRules, 'When the rules did'],
    [s, `${at}, the week`, C.restBody, 'A day with nothing on'],
    [s, `${at}, the week`, Object.values(TEMPLATE_COPY).join(', '), 'Session names'],
    [s, `${at}, the week`, Object.values(ACTIVITY_LABEL).join(', '), 'Activities they can add'],
    [s, `${at}, the week`, Object.values(INTENSITY_COPY).join(', '), 'How hard an activity is'],
    [s, `${at}, a session`, C.warmupBody, 'Warm-up'],
    ...Object.values(WARMUP_DOSE).map((d): ReviewRow => [s, `${at}, a session`, d, 'How much of a warm-up move']),
    [s, `${at}, an exercise`, Object.values(MUSCLE_COPY).join(', '), 'Muscle names'],
    [s, `${at}, a session`, C.lastTime(20, 10, false), `Under an exercise. ${ex}`],
    [s, `${at}, a session`, C.nextWeight(22.5), `The next step, once the top of the range is reached. ${ex}`],
    [s, `${at}, a session`, C.nextReps(11), `Bodyweight. ${ex}`],
    [s, `${at}, a session`, C.nextHarder('Push-up'), `${ex}`],
    [s, `${at}, a session`, C.nextSame, 'Below the top of the range'],
    [s, `${at}, a session`, C.restFor('1:30'), `Rest timer. ${ex}`],
    [s, `${at}, a session`, C.restDone, 'When the rest ends'],
    [s, `${at}, the week`, C.allDone, 'Every session done'],
    [s, `${at}, the week`, C.weekLeft, 'No sessions left this week, with some not done'],
    [s, `${at}, the week`, C.calendarNote, 'Under "Add my week to my calendar"'],
    ...(
      [
        C.add, C.addTitle, C.addGym, C.addGymLine, C.addActivityRow, C.addActivityLine, C.addWhichDay, C.addShape, C.addOwnSession, C.addOwnName, C.addOwnNameHint, C.addToDay('Saturday'),
        C.addActivityWhat, C.otherName, C.otherNameHint, C.twoToday, C.dayFull, C.minutesOther, C.minutesOnDays, C.minutesOnDay('Monday'), C.minutesBad, C.activityMinutesBad, C.minutesVary(45),
      ] as string[]
    ).map((t): ReviewRow => [s, `${at}, adding their own sessions, activities and lengths`, t, ex]),
    ...([C.drag('Long run'), C.dragHint, C.movedTo('Long run', 'Saturday'), C.justThisWeek, C.everyWeek, C.everyWeekSet('Saturday'), C.undo, C.tradePlaces] as string[]).map((t): ReviewRow => [s, `${at}, moving a session`, t, ex]),
    ...(
      [
        C.editSession, C.editDone, C.emptySession, C.emptySessionBody, C.addExercise, C.addExerciseSearch, C.addExerciseMine, C.addExerciseSame, C.addExerciseRest, C.addExerciseAll, C.addExerciseNone,
        C.addExerciseOwn('Sled push'), C.ownUnit, C.needsKit('A barbell'), C.loadsArea(areasPhrase(['knees'])), C.removeExercise('Goblet squat'), C.removedExercise('Goblet squat'), C.doseOpen('Goblet squat'), C.doseBad,
        C.swapTitle('Goblet squat'), C.swapAnything, C.ownExerciseLine,
      ] as string[]
    ).map((t): ReviewRow => [s, `${at}, changing a session`, t, ex]),
    [s, 'Calendar file', C.calendarEvent('Upper body', 45), `Event title. ${ex}`],
    [s, 'Calendar file', C.calendarBody, 'Event description'],
    [s, 'My Hub', C.hubCardNew, 'Hub card, before a plan'],
    [s, 'Stack guide', C.guideLink, 'Link, while the plan is on'],
  ]
  return rows
}

export function trainingLibraryRows(): ReviewRow[] {
  const s = 'Training library (coach review)'
  const rows: ReviewRow[] = []
  for (const e of EXERCISES) {
    const where = `Exercise: ${e.name} (${e.id})`
    const context = `Level ${e.level}; kit: ${e.kit}; left out for anyone working around: ${e.loads.length ? areasPhrase(e.loads) : 'nothing'}`
    e.steps.forEach((t, i) => rows.push([s, where, t, `Step ${i + 1}. ${context}`]))
    e.cues.forEach((t) => rows.push([s, where, t, 'Think about']))
    e.mistakes.forEach((t) => rows.push([s, where, t, 'Common mistake']))
    e.tips.forEach((t) => rows.push([s, where, t, 'Tip']))
  }
  for (const a of Object.values(ACTIVITIES)) {
    const where = `Activity: ${a.name}`
    a.steps.forEach((t, i) => rows.push([s, where, t, `How to pace it, step ${i + 1}`]))
    a.tips.forEach((t) => rows.push([s, where, t, 'Tip']))
  }
  return rows
}

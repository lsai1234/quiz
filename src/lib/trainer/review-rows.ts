/** Ask your trainer's words: rows for the review pack. */
import type { ReviewRow } from '@/lib/consult/review-pack'
import { copyRows } from '@/lib/consult/copy-rows'
import { TRAINER_COPY } from './copy'
import { VIDEO_COPY } from './video-copy'
import { DRAFT_COPY } from './draft-copy'
import { FEEDBACK_COPY } from './feedback-copy'

export function trainerCopyRows(): ReviewRow[] {
  return copyRows(
    'Ask your trainer wording',
    'My Hub (/myhub/trainer and its card), each exercise, the results page’s hub, and the trainer emails. "[Name]" stands for the name set in Settings',
    TRAINER_COPY,
    {
      realLine: ['[Name]'],
      replyWithin: [48],
      intro: ['[Name]'],
      waiting: ['[Name]'],
      left: [3],
      tooLong: [1000],
      about: ['Barbell back squat'],
      askAbout: ['[Name]'],
      homeAnswered: ['[Name]'],
      homeWaiting: ['[Name]'],
      revealTitle: ['[Name]'],
      revealBody: ['[Name]'],
      replySubject: ['[Name]'],
      replyHeading: ['[Name]'],
      replyIntro: ['Alex', '[Name]'],
      questionSubject: ['Alex'],
      questionIntro: ['Alex', 'Barbell back squat'],
      planChecking: ['[Name]'],
      planCheckingLine: ['[Name]', 24],
      planChecked: ['[Name]'],
      planCheckedLine: ['[Name]'],
      askAboutPlan: ['[Name]'],
      revealChecked: ['[Name]'],
      planEmailSubject: ['[Name]'],
      planEmailIntro: ['Alex', '[Name]'],
      contextLine: [{ set: 2, of: 3, kg: 20, reps: 8, felt: 'hard' }],
      readBy: ['[Name]'],
      medianReply: [9],
      answersOn: ['[Name]', 'Monday to Friday'],
      welcomeLabel: ['[Name]'],
      changeNote: ['Goblet squat', 'Fewer sets while your knee settles.'],
      qualifications: ['Level 3 Personal Trainer'],
    },
    { medical: 'Under the question box, and in the answer email', realPerson: 'Badge beside the trainer, everywhere they appear' },
  )
}

export function videoCopyRows(): ReviewRow[] {
  return copyRows(
    'Trainer video phase wording',
    'My Hub (/myhub/trainer, /myhub/trainer/about), the Founders Hub inbox’s ready reply, and the results page’s hub. "[Name]" stands for the name set in Settings',
    VIDEO_COPY,
    {
      formCheckConsent: ['[Name]'],
      formCheckUploading: [40],
      formCheckUntil: ['10 December'],
      videoNote: ['[Name]'],
      welcomeVideo: ['[Name]'],
      introVideo: ['[Name]'],
      aboutTitle: ['[Name]'],
      aboutLink: ['[Name]'],
      aboutReply: [24],
      aboutAsk: ['[Name]'],
      libraryLine: ['[Name]'],
      libraryMore: [5],
      proofQualified: ['Level 3 Personal Trainer'],
      proofReply: [9],
      proofReplyNote: [64],
      proofMembers: [120],
      proofWatch: ['[Name]'],
    },
  )
}

export function draftCopyRows(): ReviewRow[] {
  return copyRows(
    'AI drafts wording',
    'The Founders Hub inbox (a draft waiting beside a question) and Founders Hub → Trainer’s switch',
    DRAFT_COPY,
    {
      fromSaved: ['Squat depth'],
      fromLibrary: ['How deep should I squat?'],
    },
  )
}

export function feedbackCopyRows(): ReviewRow[] {
  return copyRows(
    'Plan feedback wording ("Not liking this? Tell [Name]")',
    'My Hub (each exercise, the plan, a workout, /myhub/trainer) and the Founders Hub inbox where a change is approved. "[Name]" stands for the name set in Settings',
    FEEDBACK_COPY,
    {
      tellExercise: ['[Name]'],
      tellPlan: ['[Name]'],
      tellPlanLine: ['[Name]'],
      titleExercise: ['Barbell back squat'],
      intro: ['[Name]'],
      send: ['[Name]'],
      tooLong: [1000],
      sentTitle: ['[Name]'],
      sentBody: ['[Name]', 24],
      withTrainer: ['[Name]'],
      withTrainerLine: ['[Name]'],
      updatedBy: ['[Name]'],
      keptBy: ['[Name]'],
      howBody: ['[Name]'],
      realLine: ['[Name]'],
      lineSwap: ['Barbell back squat', 'Goblet squat'],
      lineSets: ['Barbell back squat', 4, 3],
      lineReps: ['Barbell back squat', '8–10', '6–8'],
      lineMinutes: [45, 30],
      lineDays: ['Mon, Wed, Fri', 'Mon, Thu'],
      noteChanged: [['barbell back squat: 4 sets to 3']],
      logText: [['barbell back squat: 4 sets to 3']],
      afterFeedback: ['Too hard'],
      suggestionFrom: ['ai'],
      said: ['Alex'],
      modeChangeSub: [true],
      noteHint: ['[Name]'],
    },
    { medical: 'Under the feedback form', hurtsNote: 'Shown when they pick "It hurts"', notePain: 'Added to the suggested note when they say it hurts' },
  )
}

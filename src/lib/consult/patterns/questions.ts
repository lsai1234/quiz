/**
 * Amp's pattern engine, phase 2: the question bank.
 *
 * Every question feeds one or more traits. An answer adds evidence: towards a
 * trait being there (high) or clearly not (low), at a weight of 1 (a hint),
 * 2 (a clear sign) or 3 (about as telling as one answer gets).
 *
 * Three kinds:
 *   direct    asks about the thing itself ("How long does a cold last?")
 *   indirect  an everyday moment that gives it away ("A meal is an hour late…")
 *   flipped   a statement where "Me" points away from a problem, so someone
 *             who agrees with everything ends up roughly where they started
 *
 * Two formats: a choice between options, or a statement answered Me,
 * Sometimes or Not me.
 *
 * ── How they're written ─────────────────────────────────────────────────────
 * Plain, current British English, the way a good GP or coach would ask. One
 * idea per question. Real, recognisable moments: a commute, a call, a phone in
 * bed, a desk lunch. Options that don't overlap, with an honest middle. No
 * jargon, no conditions, no claims, no exclamation marks, no gimmicks.
 * `check.ts` holds every question to that, and to the coverage rules.
 */

import type { AreaId, ComplaintId } from './types'
import type { TraitId } from './traits'

/** An answer's effect on one trait. */
export interface Evidence {
  trait: TraitId
  high: boolean
  /** 1 a hint, 2 a clear sign, 3 about as telling as one answer gets. */
  w: 1 | 2 | 3
}

export type QuestionKind = 'direct' | 'indirect' | 'flipped'

/** Who a question is for. Unset: everyone. */
export type AskIf = 'trains' | 'female-under-55' | 'female-40-plus'

export interface OptionDef {
  id: string
  label: string
  evidence: Evidence[]
}

export interface QuestionDef {
  id: string
  area: AreaId
  kind: QuestionKind
  format: 'choice' | 'statement'
  text: string
  /** A short line under the question, where it needs one. */
  hint?: string
  options: OptionDef[]
  /** Asked gently, with a way not to answer. */
  sensitive?: boolean
  askIf?: AskIf
  /** For a lookalike question: the complaints it helps split. For review only. */
  splits?: ComplaintId[]
}

const up = (trait: TraitId, w: Evidence['w'] = 2): Evidence => ({ trait, high: true, w })
const dn = (trait: TraitId, w: Evidence['w'] = 2): Evidence => ({ trait, high: false, w })

type Opt = [label: string, ...evidence: Evidence[]]
interface Extra { sensitive?: boolean; askIf?: AskIf; splits?: ComplaintId[]; hint?: string }

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 32)

/** A question with options. */
function ask(id: string, area: AreaId, kind: QuestionKind, text: string, opts: Opt[], extra: Extra = {}): QuestionDef {
  return { id, area, kind, format: 'choice', text, options: opts.map(([label, ...evidence]) => ({ id: slug(label), label, evidence })), ...extra }
}

const soften = (e: Evidence): Evidence | null => (e.w > 1 ? { ...e, w: (e.w - 1) as Evidence['w'] } : null)
const opposite = (e: Evidence): Evidence => ({ ...e, high: !e.high, w: (Math.max(1, e.w - 1)) as Evidence['w'] })

/**
 * A statement, answered Me, Sometimes or Not me. "Me" counts in full,
 * "Sometimes" a step lighter, and "Not me" a step lighter the other way.
 */
function say(id: string, area: AreaId, kind: QuestionKind, text: string, evidence: Evidence[], extra: Extra = {}): QuestionDef {
  return {
    id,
    area,
    kind,
    format: 'statement',
    text,
    options: [
      { id: 'me', label: 'Me', evidence },
      { id: 'sometimes', label: 'Sometimes', evidence: evidence.map(soften).filter((e): e is Evidence => e !== null) },
      { id: 'not-me', label: 'Not me', evidence: evidence.map(opposite) },
    ],
    ...extra,
  }
}

const RATHER_NOT: Opt = ['I’d rather not say']

/**
 * The one training question for everyone: whether they exercise at all. In the
 * pattern-led consult it's how Amp learns whether to ask the rest.
 */
export const TRAINS_GATE = 'tr-how-often'

export const QUESTIONS: QuestionDef[] = [
  /* ── Energy & sleep ─────────────────────────────────────────────────── */
  ask('es-tired-days', 'energy-sleep', 'direct', 'In a typical week, how many days do you feel tired?', [
    ['One or two', dn('tired-most-days')],
    ['Three or four', up('tired-most-days', 1)],
    ['Most days', up('tired-most-days', 3)],
  ]),
  ask('es-rested-last', 'energy-sleep', 'indirect', 'When did you last wake up feeling properly rested?', [
    ['This week', dn('tired-most-days'), dn('sleep-debt', 1)],
    ['Sometime this month', dn('tired-most-days', 1)],
    ['On holiday, maybe', up('sleep-debt', 1), up('fixed-by-time-off', 1)],
    ['I honestly can’t remember', up('tired-most-days'), up('fixed-by-nothing', 1)],
  ]),
  ask('es-alarm', 'energy-sleep', 'indirect', 'Your alarm goes off on a workday. What usually happens?', [
    ['I’m already awake', dn('sleep-debt')],
    ['I get up straight away', dn('sleep-debt', 1)],
    ['I snooze once', up('sleep-debt', 1)],
    ['I snooze more than once', up('sleep-debt'), up('morning-low', 1)],
  ]),
  ask('es-weekend', 'energy-sleep', 'indirect', 'On a free weekend morning, how much longer do you sleep than on a workday?', [
    ['About the same', dn('sleep-debt')],
    ['Up to an hour longer', dn('sleep-debt', 1)],
    ['One to two hours longer', up('sleep-debt')],
    ['More than two hours longer', up('sleep-debt', 3)],
  ], { splits: ['tired'] }),
  say('es-wake-before-alarm', 'energy-sleep', 'flipped', 'You usually wake up just before your alarm.', [dn('sleep-debt')]),
  say('es-catch-up', 'energy-sleep', 'indirect', 'You often catch up on sleep at the weekend.', [up('sleep-debt')]),
  ask('es-hours', 'energy-sleep', 'direct', 'On a work night, how many hours do you actually sleep?', [
    ['Under 6', up('sleep-short', 3)],
    ['6 to 7', up('sleep-short')],
    ['7 to 8', dn('sleep-short', 1)],
    ['Over 8', dn('sleep-short')],
  ]),
  say('es-seven-hours', 'energy-sleep', 'flipped', 'Most work nights, you get seven hours’ sleep or more.', [dn('sleep-short')]),
  ask('es-bed-wake', 'energy-sleep', 'direct', 'On work nights, how long is it from lights out to your alarm?', [
    ['Under 6½ hours', up('sleep-short', 3)],
    ['6½ to 7½ hours', up('sleep-short', 1)],
    ['7½ hours or more', dn('sleep-short')],
  ]),
  say('es-enough-sleep', 'energy-sleep', 'flipped', 'You usually get the sleep you need on work nights.', [dn('sleep-debt'), dn('sleep-short', 1)]),
  ask('es-nod-off', 'energy-sleep', 'indirect', 'If you sat somewhere quiet at 3pm, how likely is it you’d nod off?', [
    ['Very unlikely', dn('nod-off')],
    ['Possible', up('nod-off', 1)],
    ['Very likely', up('nod-off', 3), up('sleep-debt', 1)],
  ], { splits: ['tired'] }),
  say('es-passenger', 'energy-sleep', 'indirect', 'As a passenger on a long car or train ride, you tend to fall asleep.', [up('nod-off')]),
  say('es-yawning', 'energy-sleep', 'indirect', 'You’re yawning through meetings or calls most afternoons.', [up('nod-off', 1), up('afternoon-dip', 1), up('sleep-debt', 1)]),
  say('es-alert-afternoon', 'energy-sleep', 'flipped', 'You stay alert through the afternoon, even sitting still.', [dn('nod-off'), dn('afternoon-dip', 1)]),
  ask('es-two-good-nights', 'energy-sleep', 'indirect', 'After two good nights’ sleep, how do you feel?', [
    ['Like a new person', up('fixed-by-lie-in', 3)],
    ['A bit better', up('fixed-by-lie-in', 1)],
    ['Much the same', dn('fixed-by-lie-in', 3)],
  ], { splits: ['tired', 'mood'] }),
  say('es-lie-in-sets-up', 'energy-sleep', 'indirect', 'A long lie-in at the weekend sets you up for the week.', [up('fixed-by-lie-in')]),
  say('es-still-tired', 'energy-sleep', 'direct', 'However much you sleep, you still wake up tired.', [dn('fixed-by-lie-in'), up('fixed-by-nothing', 1)], { splits: ['tired'] }),
  ask('es-evenings', 'energy-sleep', 'indirect', 'How do your evenings usually end?', [
    ['Winding down, ready for bed', dn('evening-wired'), dn('slow-to-drop-off', 1)],
    ['Tired but wired, and slow to drop off', up('evening-wired'), up('slow-to-drop-off')],
    ['On my phone in bed, later than I meant', up('screens-late'), up('body-clock-late', 1)],
    ['Nodding off on the sofa', up('nod-off'), up('sleep-debt', 1)],
  ], { splits: ['sleep'] }),
  ask('es-drop-off', 'energy-sleep', 'direct', 'How long does it usually take you to fall asleep?', [
    ['Under 15 minutes', dn('slow-to-drop-off')],
    ['15 to 30 minutes', dn('slow-to-drop-off', 1)],
    ['30 minutes to an hour', up('slow-to-drop-off')],
    ['Over an hour', up('slow-to-drop-off', 3)],
  ]),
  say('es-asleep-quickly', 'energy-sleep', 'flipped', 'You’re usually asleep within 15 minutes of turning the light off.', [dn('slow-to-drop-off')]),
  say('es-wired', 'energy-sleep', 'indirect', 'You can feel exhausted all day, then wide awake the moment you get into bed.', [up('evening-wired', 3)], { splits: ['sleep'] }),
  ask('es-wired-often', 'energy-sleep', 'direct', 'How often are you tired all day, then wide awake at bedtime?', [
    ['Rarely', dn('evening-wired')],
    ['Now and then', up('evening-wired', 1)],
    ['Most nights', up('evening-wired', 3)],
  ], { splits: ['sleep'] }),
  say('es-ready-for-bed', 'energy-sleep', 'flipped', 'By bedtime, you’re ready to sleep.', [dn('evening-wired')]),
  ask('es-wake-night', 'energy-sleep', 'direct', 'How often do you wake in the night and struggle to get back to sleep?', [
    ['Rarely', dn('sleep-broken')],
    ['Once or twice a week', up('sleep-broken', 1)],
    ['Most nights', up('sleep-broken', 3)],
  ]),
  say('es-small-hours', 'energy-sleep', 'indirect', 'You often find yourself awake at 3 or 4am with your mind going.', [up('sleep-broken'), up('mental-load', 1)], { splits: ['sleep'] }),
  say('es-sleep-through', 'energy-sleep', 'flipped', 'Once you’re asleep, you usually sleep through until morning.', [dn('sleep-broken')]),
  ask('es-best-time', 'energy-sleep', 'indirect', 'If you could choose, when would you do two hours of hard, focused work?', [
    ['Early morning', dn('body-clock-late')],
    ['Late morning', dn('body-clock-late', 1)],
    ['Afternoon'],
    ['Evening', up('body-clock-late')],
  ], { splits: ['tired'] }),
  ask('es-free-bedtime', 'energy-sleep', 'indirect', 'With nothing on the next day, what time would you naturally go to bed?', [
    ['Before 10pm', dn('body-clock-late')],
    ['10 to 11pm', dn('body-clock-late', 1)],
    ['11pm to midnight', up('body-clock-late', 1)],
    ['After midnight', up('body-clock-late', 3)],
  ]),
  say('es-second-wind', 'energy-sleep', 'indirect', 'You often get a second wind late in the evening.', [up('body-clock-late'), up('evening-wired', 1)]),
  ask('es-alarm-early', 'energy-sleep', 'direct', 'Compared with when you’d wake naturally, your workday alarm goes off…', [
    ['About the same time', dn('early-schedule')],
    ['Up to an hour earlier', up('early-schedule', 1)],
    ['More than an hour earlier', up('early-schedule', 3)],
  ]),
  say('es-starts-early', 'energy-sleep', 'direct', 'Your workday starts earlier than your body would choose.', [up('early-schedule')]),
  say('es-fine-weekends', 'energy-sleep', 'indirect', 'You feel fine at weekends, when you can sleep on your own schedule.', [up('early-schedule'), up('body-clock-late', 1)], { splits: ['tired'] }),
  ask('es-first-hour', 'energy-sleep', 'indirect', 'How long after waking until you feel properly awake?', [
    ['Straight away', dn('morning-low')],
    ['Half an hour or so'],
    ['An hour or more', up('morning-low')],
    ['Not until I’ve had a coffee', up('morning-low', 1), up('caffeine-reliant')],
  ]),
  say('es-sharp-mornings', 'energy-sleep', 'flipped', 'You’re at your sharpest first thing in the morning.', [dn('morning-low'), dn('body-clock-late', 1)]),
  ask('es-worst-time', 'energy-sleep', 'indirect', 'When is tiredness at its worst for you?', [
    ['First thing', up('morning-low'), up('body-clock-late', 1)],
    ['Early afternoon', up('afternoon-dip')],
    ['It comes and goes with meals', up('meal-dependent')],
    ['All day long', up('tired-most-days'), up('nod-off', 1)],
  ], { splits: ['tired'] }),
  ask('es-afternoon', 'energy-sleep', 'direct', 'How’s your energy between 2pm and 4pm on a workday?', [
    ['Steady', dn('afternoon-dip')],
    ['A small dip', up('afternoon-dip', 1)],
    ['A big slump', up('afternoon-dip', 3)],
  ]),
  ask('es-4pm', 'energy-sleep', 'indirect', 'It’s 4pm on a workday. What would you most like?', [
    ['A nap', up('nod-off'), up('sleep-debt', 1)],
    ['Something to eat', up('meal-dependent'), up('fixed-by-food', 1)],
    ['A coffee', up('caffeine-reliant')],
    ['A walk outside', up('sitting-long', 1)],
    ['Nothing, I’m fine', dn('afternoon-dip')],
  ], { splits: ['tired'] }),
  say('es-nothing-helps', 'energy-sleep', 'direct', 'Even after a good night, a decent meal and a quiet weekend, you still feel tired.', [up('fixed-by-nothing', 3), dn('fixed-by-lie-in', 1)], { splits: ['tired'] }),
  ask('es-what-helps', 'energy-sleep', 'direct', 'When you’re running low, what helps most?', [
    ['A good night’s sleep', up('fixed-by-lie-in')],
    ['Something to eat', up('fixed-by-food')],
    ['Getting outside in the sun', up('fixed-by-sun')],
    ['A few days off', up('fixed-by-time-off')],
    ['An easier week of training', up('fixed-by-rest-week')],
    ['A glass of water', up('fixed-by-water')],
    ['Nothing seems to', up('fixed-by-nothing', 3)],
  ], { splits: ['tired', 'mood', 'focus'] }),
  ask('es-last-tired-day', 'energy-sleep', 'indirect', 'Think of your last really tired day. Looking back, what was behind it?', [
    ['A short night', up('sleep-debt', 1), up('fixed-by-lie-in', 1)],
    ['Hardly eating', up('meal-gaps')],
    ['A stressful day', up('mental-load')],
    ['A hard session the day before', up('recovery-slow')],
    ['No idea', up('fixed-by-nothing', 1)],
  ], { splits: ['tired'] }),

  /* ── Mood & stress ──────────────────────────────────────────────────── */
  ask('ms-tabs', 'mood-stress', 'indirect', 'How many tabs are open in your head right now?', [
    ['One or two', dn('mental-load')],
    ['A handful', up('mental-load', 1)],
    ['Too many to count', up('mental-load', 3)],
  ]),
  ask('ms-load', 'mood-stress', 'direct', 'How much is on your plate at the moment, at work and at home?', [
    ['Less than usual', dn('mental-load')],
    ['About normal', dn('mental-load', 1)],
    ['More than usual', up('mental-load')],
    ['Far too much', up('mental-load', 3)],
  ]),
  say('ms-manageable', 'mood-stress', 'flipped', 'Your to-do list feels manageable at the moment.', [dn('mental-load')]),
  ask('ms-sunday', 'mood-stress', 'indirect', 'How do Sunday evenings usually feel?', [
    ['Relaxed', dn('mental-load', 1)],
    ['Fine'],
    ['Heavy, already thinking about the week', up('mental-load')],
  ]),
  ask('ms-holiday', 'mood-stress', 'indirect', 'On holiday, how long does it take you to properly switch off?', [
    ['A day or so', dn('switch-off-hard')],
    ['Most of the first week', up('switch-off-hard'), up('fixed-by-time-off', 1)],
    ['I never fully do', up('switch-off-hard', 3)],
  ], { splits: ['tired'] }),
  say('ms-switch-off', 'mood-stress', 'flipped', 'Most evenings, you switch off from work without trying.', [dn('switch-off-hard')]),
  say('ms-messages', 'mood-stress', 'indirect', 'You check work messages in the evening or at weekends, even when you don’t need to.', [up('switch-off-hard'), up('mental-load', 1)]),
  say('ms-sit-still', 'mood-stress', 'indirect', 'You find it hard to sit and do nothing without feeling you should be doing something.', [up('switch-off-hard')]),
  ask('ms-lights-off', 'mood-stress', 'indirect', 'When the lights go off, what’s usually on your mind?', [
    ['Not much', dn('mental-load', 1), dn('switch-off-hard', 1)],
    ['Tomorrow’s to-do list', up('mental-load')],
    ['Something from today, on repeat', up('switch-off-hard'), up('slow-to-drop-off', 1)],
    ['I’m asleep before I notice', dn('slow-to-drop-off')],
  ], { splits: ['sleep'] }),
  ask('ms-breaks', 'mood-stress', 'indirect', 'How often do you take a proper break during the workday?', [
    ['Every day', dn('switch-off-hard', 1), dn('eats-fast', 1)],
    ['Now and then'],
    ['Hardly ever', up('switch-off-hard', 1), up('mental-load', 1), up('eats-fast', 1)],
  ]),
  ask('ms-shoulders', 'mood-stress', 'indirect', 'By the end of a workday, your shoulders and jaw feel…', [
    ['Relaxed', dn('tension')],
    ['A bit tight', up('tension', 1)],
    ['Tight, every day', up('tension', 3)],
  ]),
  say('ms-no-tension', 'mood-stress', 'flipped', 'You rarely notice tension in your shoulders or jaw.', [dn('tension')]),
  say('ms-clench', 'mood-stress', 'indirect', 'You’ve been told you clench or grind your teeth at night.', [up('tension'), up('sleep-broken', 1)]),
  ask('ms-queue', 'mood-stress', 'indirect', 'Someone pushes in front of you in a queue. What happens?', [
    ['I let it go', dn('short-fuse')],
    ['I’m irritated for a moment'],
    ['It bothers me for the next hour', up('short-fuse', 3)],
  ]),
  say('ms-patience', 'mood-stress', 'flipped', 'Little things rarely get under your skin.', [dn('short-fuse')]),
  ask('ms-snap-when', 'mood-stress', 'indirect', 'When are you most likely to snap at someone?', [
    ['When I’m hungry', up('meal-dependent'), up('short-fuse', 1)],
    ['After a bad night', up('sleep-debt', 1), up('short-fuse', 1)],
    ['In a busy week', up('mental-load'), up('short-fuse', 1)],
    ['Rarely, honestly', dn('short-fuse')],
  ], { splits: ['mood'] }),
  ask('ms-fun', 'mood-stress', 'indirect', 'When did you last do something just because you enjoy it?', [
    ['In the last few days', dn('enjoyment-low')],
    ['In the last month'],
    ['I can’t remember', up('enjoyment-low', 3)],
  ]),
  say('ms-look-forward', 'mood-stress', 'flipped', 'You usually have something to look forward to at the weekend.', [dn('enjoyment-low')]),
  ask('ms-enjoy', 'mood-stress', 'direct', 'How do you feel about the things you used to enjoy?', [
    ['I still enjoy them', dn('enjoyment-low')],
    ['Less than I did', up('enjoyment-low')],
    ['I’ve lost interest', up('enjoyment-low'), up('low-days')],
    RATHER_NOT,
  ], { sensitive: true }),
  ask('ms-flat', 'mood-stress', 'direct', 'Over the last two weeks, how often have you felt flat or low?', [
    ['Hardly at all', dn('low-days')],
    ['Some days', up('low-days', 1)],
    ['Most days', up('low-days', 3)],
    RATHER_NOT,
  ], { sensitive: true, splits: ['mood'] }),
  ask('ms-mood-lately', 'mood-stress', 'direct', 'How would you describe your mood lately?', [
    ['Mostly good', dn('low-days')],
    ['Up and down', up('low-days', 1)],
    ['Mostly low', up('low-days', 3)],
    RATHER_NOT,
  ], { sensitive: true, splits: ['mood'] }),
  ask('ms-after-busy', 'mood-stress', 'indirect', 'When a busy patch at work ends, what tends to happen?', [
    ['I bounce straight back', dn('busy-spell-crash')],
    ['I’m wiped out for a few days', up('busy-spell-crash')],
    ['I come down with something', up('busy-spell-crash', 3), up('ill-often', 1)],
  ], { splits: ['ill'] }),
  ask('ms-days-off', 'mood-stress', 'indirect', 'When you take a few days off, when do you start to feel like yourself again?', [
    ['On the first day', up('fixed-by-lie-in', 1), dn('switch-off-hard', 1), dn('fixed-by-time-off', 1)],
    ['After two or three days', up('fixed-by-time-off', 3)],
    ['Not until near the end', up('fixed-by-time-off'), up('switch-off-hard', 1)],
    ['It doesn’t make much difference', up('fixed-by-nothing')],
  ], { splits: ['tired', 'focus'] }),

  /* ── Getting ill ────────────────────────────────────────────────────── */
  ask('gi-colds', 'getting-ill', 'direct', 'How many colds or bugs have you had in the last year?', [
    ['None', dn('ill-often')],
    ['One or two', dn('ill-often', 1)],
    ['Three or four', up('ill-often')],
    ['Five or more', up('ill-often', 3)],
  ]),
  say('gi-passes-by', 'getting-ill', 'flipped', 'When a cold goes round, it usually passes you by.', [dn('ill-often')]),
  ask('gi-run-down', 'getting-ill', 'direct', 'How often do you feel run down, as if you’re about to get ill?', [
    ['Rarely', dn('ill-often', 1)],
    ['Now and then'],
    ['Often', up('ill-often'), up('slow-bounce', 1)],
  ]),
  ask('gi-length', 'getting-ill', 'direct', 'When you get a cold, how long does it usually last?', [
    ['A few days', dn('slow-bounce')],
    ['About a week'],
    ['Two weeks or more', up('slow-bounce', 3)],
  ]),
  say('gi-lingers', 'getting-ill', 'indirect', 'A cough or cold often hangs around long after everyone else’s has gone.', [up('slow-bounce')]),
  say('gi-shake-off', 'getting-ill', 'flipped', 'You usually shake off a cold in a few days.', [dn('slow-bounce')]),
  ask('gi-when', 'getting-ill', 'indirect', 'When do you tend to come down with something?', [
    ['After a busy spell', up('busy-spell-crash', 3)],
    ['In the winter months', up('ill-winter', 3)],
    ['After hard training or an event', up('ill-after-training', 3)],
    ['There’s no real pattern'],
    ['I rarely get ill', dn('ill-often')],
  ], { splits: ['ill'] }),
  ask('gi-last-winter', 'getting-ill', 'direct', 'Last winter, how long did you spend feeling under the weather?', [
    ['Hardly any time', dn('ill-winter', 1), dn('ill-often', 1)],
    ['A week or two'],
    ['Several weeks', up('ill-winter'), up('slow-bounce', 1)],
  ]),
  say('gi-winter-colds', 'getting-ill', 'direct', 'Most of your colds come between November and March.', [up('ill-winter')], { splits: ['ill'] }),
  say('gi-first-days-holiday', 'getting-ill', 'indirect', 'You tend to get ill in the first few days of a holiday.', [up('busy-spell-crash', 3)], { splits: ['ill'] }),
  say('gi-after-event', 'getting-ill', 'indirect', 'After a race, a big event or a hard block of training, you often come down with something.', [up('ill-after-training', 3)], { askIf: 'trains', splits: ['ill'] }),
  say('gi-short-nights', 'getting-ill', 'indirect', 'A few short nights in a row and you can feel a sore throat coming on.', [up('ill-often', 1), up('sleep-debt', 1)], { splits: ['ill'] }),

  /* ── Food ───────────────────────────────────────────────────────────── */
  ask('fd-lately', 'food', 'indirect', 'How has your eating been lately?', [
    ['Regular meals, much as usual', dn('eating-less', 1), dn('meal-gaps', 1)],
    ['Smaller or fewer meals than I used to', up('eating-less')],
    ['Skipping meals when I’m busy', up('meal-gaps')],
    ['Grazing through the evening', up('evening-graze')],
  ]),
  ask('fd-late-meal', 'food', 'indirect', 'A meal is an hour later than usual. How are you?', [
    ['Fine', dn('meal-dependent')],
    ['Peckish'],
    ['Shaky, snappy or struggling to focus', up('meal-dependent', 3)],
  ], { splits: ['tired', 'mood', 'focus'] }),
  say('fd-miss-lunch', 'food', 'flipped', 'You could miss lunch and not really notice.', [dn('meal-dependent')]),
  say('fd-steady', 'food', 'flipped', 'Your energy stays steady whether you eat at noon or at 2pm.', [dn('meal-dependent')]),
  say('fd-hangry', 'food', 'indirect', 'People have told you you’re grumpy when you’re hungry.', [up('meal-dependent'), up('short-fuse', 1)]),
  ask('fd-eating-helps', 'food', 'indirect', 'When you feel flat in the afternoon, what does eating something do?', [
    ['Perks me up within half an hour', up('fixed-by-food', 3)],
    ['Helps a little', up('fixed-by-food', 1)],
    ['Makes no difference', dn('fixed-by-food', 3)],
    ['Makes me sleepier', dn('fixed-by-food', 1), up('afternoon-dip', 1)],
  ], { splits: ['tired', 'focus'] }),
  ask('fd-first-meal', 'food', 'direct', 'When do you usually have your first proper meal?', [
    ['Within an hour of waking', dn('meal-gaps')],
    ['Mid-morning', dn('meal-gaps', 1)],
    ['Lunchtime', up('meal-gaps')],
    ['Afternoon or later', up('meal-gaps', 3)],
  ]),
  ask('fd-breakfast', 'food', 'direct', 'What’s breakfast on a typical workday?', [
    ['Something with protein, like eggs or yoghurt', dn('meal-gaps', 1), dn('protein-low', 1)],
    ['Toast, cereal or fruit'],
    ['Just a coffee', up('meal-gaps'), up('caffeine-reliant', 1)],
    ['Nothing', up('meal-gaps', 3)],
  ]),
  ask('fd-skip', 'food', 'direct', 'How often do you skip a meal or eat on the run?', [
    ['Rarely', dn('meal-gaps')],
    ['A couple of times a week', up('meal-gaps', 1)],
    ['Most days', up('meal-gaps', 3)],
  ]),
  say('fd-same-times', 'food', 'flipped', 'You eat at roughly the same times every day.', [dn('meal-gaps')]),
  ask('fd-hungry-again', 'food', 'indirect', 'How long after lunch until you’re hungry again?', [
    ['Not until dinner', dn('meal-dependent', 1)],
    ['Two or three hours'],
    ['Within an hour', up('meal-dependent', 1), up('protein-low', 1)],
  ]),
  say('fd-protein-every-meal', 'food', 'flipped', 'There’s some protein with every meal you eat, like meat, fish, eggs, dairy, tofu or beans.', [dn('protein-low')]),
  ask('fd-protein-plate', 'food', 'direct', 'On a typical dinner plate, how much is protein, like meat, fish, eggs, tofu or beans?', [
    ['About a quarter of the plate or more', dn('protein-low')],
    ['A small side', up('protein-low', 1)],
    ['Usually none', up('protein-low', 3)],
  ]),
  ask('fd-protein-meals', 'food', 'indirect', 'How many of your meals include a proper portion of protein, like meat, fish, eggs, tofu or beans?', [
    ['All of them', dn('protein-low')],
    ['Two a day', dn('protein-low', 1)],
    ['One a day', up('protein-low', 1)],
    ['Hardly any', up('protein-low')],
  ]),
  ask('fd-sweet', 'food', 'indirect', 'Mid-afternoon, how often do you reach for something sweet?', [
    ['Rarely', dn('sweet-cravings')],
    ['A few times a week', up('sweet-cravings', 1)],
    ['Most days', up('sweet-cravings', 3)],
  ]),
  say('fd-no-snacks', 'food', 'flipped', 'Afternoons pass without you thinking about snacks.', [dn('sweet-cravings')]),
  ask('fd-cupboards', 'food', 'indirect', 'Late in the evening, how often do you end up raiding the cupboards?', [
    ['Rarely', dn('evening-graze')],
    ['Sometimes', up('evening-graze', 1)],
    ['Most nights', up('evening-graze', 3), up('meal-gaps', 1)],
  ]),
  say('fd-after-dinner', 'food', 'indirect', 'You’re often hungry again an hour or two after dinner.', [up('evening-graze'), up('meal-gaps', 1)]),
  ask('fd-plants', 'food', 'direct', 'Roughly how many different plants do you eat in a week?', [
    ['Under 10', up('plants-few', 3)],
    ['10 to 20', up('plants-few', 1)],
    ['20 to 30', dn('plants-few', 1)],
    ['Over 30', dn('plants-few', 3)],
  ], { hint: 'Fruit, veg, beans, nuts, seeds and grains all count.' }),
  ask('fd-veg', 'food', 'indirect', 'How many of your meals include veg or salad?', [
    ['Most of them', dn('plants-few')],
    ['About half'],
    ['One a day, if that', up('plants-few')],
  ]),
  ask('fd-how-you-eat', 'food', 'direct', 'Which best describes how you eat?', [
    ['I eat meat and fish', dn('plant-based', 3)],
    ['Vegetarian', dn('plant-based')],
    ['Mostly plant-based', up('plant-based', 1)],
    ['Vegan or fully plant-based', up('plant-based', 3)],
  ]),
  ask('fd-meat-days', 'food', 'indirect', 'How many days a week do you eat meat or fish?', [
    ['Most days', dn('plant-based')],
    ['A few days', dn('plant-based', 1)],
    ['Rarely', up('plant-based', 1)],
    ['Never', up('plant-based', 3)],
  ]),
  say('fd-fish-most-weeks', 'food', 'flipped', 'Oily fish, like salmon or sardines, is on your plate most weeks.', [dn('no-oily-fish')]),
  ask('fd-oily-fish', 'food', 'direct', 'How often do you eat oily fish, like salmon, mackerel or sardines?', [
    ['Once a week or more', dn('no-oily-fish', 3)],
    ['Once or twice a month', up('no-oily-fish', 1)],
    ['Rarely or never', up('no-oily-fish', 3)],
  ]),
  ask('fd-eating-less', 'food', 'direct', 'Compared with a year ago, how much are you eating?', [
    ['More', dn('eating-less')],
    ['About the same', dn('eating-less')],
    ['A bit less', up('eating-less', 1)],
    ['A lot less', up('eating-less', 3)],
  ]),
  say('fd-smaller-portions', 'food', 'indirect', 'Your portions have got smaller without you really trying.', [up('eating-less')]),
  say('fd-appetite', 'food', 'indirect', 'Your appetite isn’t what it used to be.', [up('eating-less')]),

  /* ── Drinks & caffeine ──────────────────────────────────────────────── */
  ask('dr-water', 'drinks', 'direct', 'How much water, squash or herbal tea do you drink on a normal day?', [
    ['Under a litre', up('fluids-low', 3)],
    ['One to two litres', dn('fluids-low', 1)],
    ['Over two litres', dn('fluids-low', 3)],
    ['I’ve no idea', up('fluids-low', 1)],
  ]),
  say('dr-forget', 'drinks', 'indirect', 'You get to the end of the day and realise you’ve hardly drunk anything.', [up('fluids-low', 3)]),
  say('dr-bottle', 'drinks', 'flipped', 'You keep a water bottle with you and get through it most days.', [dn('fluids-low')]),
  ask('dr-colour', 'drinks', 'indirect', 'By mid-afternoon, what colour is your pee usually?', [
    ['Pale', dn('fluids-low')],
    ['Straw yellow'],
    ['Dark yellow', up('fluids-low', 3)],
  ], { splits: ['focus', 'cramps'] }),
  say('dr-water-clears', 'drinks', 'indirect', 'When you get a dull head in the afternoon, a couple of glasses of water usually clears it.', [up('fixed-by-water', 3)], { splits: ['focus'] }),
  ask('dr-miss-coffee', 'drinks', 'indirect', 'You miss your usual morning coffee or tea. By 11am you’re…', [
    ['Fine', dn('caffeine-reliant')],
    ['A bit foggy', up('caffeine-reliant', 1)],
    ['Headachy and grim', up('caffeine-reliant', 3)],
    ['I don’t drink it', dn('caffeine-reliant', 3), dn('caffeine-high', 3)],
  ], { splits: ['tired', 'focus'] }),
  say('dr-fine-without', 'drinks', 'flipped', 'You’re fine first thing without any caffeine.', [dn('caffeine-reliant')]),
  say('dr-after-coffee', 'drinks', 'indirect', 'About an hour after a coffee, you often feel flatter than before you had it.', [up('caffeine-reliant'), up('caffeine-high', 1)], { splits: ['tired', 'focus'] }),
  ask('dr-energy-drinks', 'drinks', 'direct', 'How often do you have an energy drink or a pre-workout?', [
    ['Never', dn('caffeine-high', 1)],
    ['Now and then'],
    ['Most days', up('caffeine-high'), up('caffeine-reliant', 1)],
  ]),
  ask('dr-last-cup', 'drinks', 'direct', 'When’s your last caffeinated drink of the day, usually?', [
    ['Before noon', dn('caffeine-late')],
    ['Early afternoon', dn('caffeine-late', 1)],
    ['After 3pm', up('caffeine-late')],
    ['In the evening', up('caffeine-late', 3)],
  ], { splits: ['sleep'], hint: 'Coffee, tea, energy drinks and pre-workout all count.' }),
  say('dr-afternoon-cup', 'drinks', 'indirect', 'A coffee or tea mid-afternoon or later is part of your routine.', [up('caffeine-late')], { splits: ['sleep'] }),
  say('dr-caffeine-cut-off', 'drinks', 'flipped', 'Your last coffee or tea of the day is before lunch.', [dn('caffeine-late')]),
  ask('dr-4pm-coffee', 'drinks', 'indirect', 'If you had a coffee at 4pm, would it affect your sleep?', [
    ['Not at all', dn('caffeine-sensitive')],
    ['A little', up('caffeine-sensitive', 1)],
    ['Definitely', up('caffeine-sensitive', 3)],
    ['I wouldn’t risk it', up('caffeine-sensitive')],
  ]),
  say('dr-late-coffee-fine', 'drinks', 'flipped', 'You can have coffee late in the day and still sleep well.', [dn('caffeine-sensitive')]),
  ask('dr-alcohol', 'drinks', 'direct', 'How many evenings a week do you have an alcoholic drink?', [
    ['None', dn('alcohol-evenings')],
    ['One or two', dn('alcohol-evenings', 1)],
    ['Three or four', up('alcohol-evenings')],
    ['Five or more', up('alcohol-evenings', 3)],
  ]),
  say('dr-unwind', 'drinks', 'indirect', 'A drink in the evening is how you unwind before bed.', [up('alcohol-evenings'), up('switch-off-hard', 1)]),
  say('dr-dry-evenings', 'drinks', 'flipped', 'Most of your evenings are alcohol-free.', [dn('alcohol-evenings')]),

  /* ── Training & recovery ────────────────────────────────────────────── */
  // The training gate: asked of everyone, and its answer decides whether the
  // training-only questions are asked at all (see `TRAINS_GATE`).
  ask('tr-how-often', 'training', 'direct', 'How often do you exercise in a normal week?', [
    ['Not at the moment', dn('training-load')],
    ['Once or twice', dn('training-load', 1)],
    ['Three or four times', up('training-load', 1)],
    ['Five times or more', up('training-load')],
  ]),
  ask('tr-sessions-feel', 'training', 'indirect', 'How have your last few sessions felt?', [
    ['Easier than they should', dn('recovery-slow')],
    ['About right', dn('recovery-slow', 1)],
    ['Harder than they should', up('recovery-slow', 3)],
  ], { askIf: 'trains' }),
  ask('tr-in-the-way', 'training', 'indirect', 'What gets in the way of your training most often?', [
    ['Still feeling the last session', up('recovery-slow')],
    ['Running out of steam partway through', up('trains-fasted', 1), up('meal-dependent', 1)],
    ['Cramp, or feeling drained after a sweaty one', up('sweat-heavy'), up('cramps', 1)],
    ['Not much, it’s going well', dn('recovery-slow', 1)],
  ], { askIf: 'trains' }),
  ask('tr-stairs-after', 'training', 'indirect', 'Two days after a hard leg session, the stairs are…', [
    ['No problem', dn('recovery-slow')],
    ['A bit stiff'],
    ['A sideways job', up('recovery-slow')],
  ], { askIf: 'trains' }),
  ask('tr-soreness', 'training', 'direct', 'After a hard session, how long does soreness usually last?', [
    ['A day or less', dn('recovery-slow')],
    ['Two or three days', up('recovery-slow', 1)],
    ['Most of the week', up('recovery-slow', 3)],
  ], { askIf: 'trains', splits: ['aches'] }),
  say('tr-quick-recovery', 'training', 'flipped', 'You recover from hard sessions quickly.', [dn('recovery-slow')], { askIf: 'trains' }),
  ask('tr-progress', 'training', 'indirect', 'Over the last two months, your strength or fitness has…', [
    ['Improved', dn('recovery-slow')],
    ['Stayed the same', up('recovery-slow', 1)],
    ['Gone backwards', up('recovery-slow')],
  ], { askIf: 'trains', splits: ['strength'] }),
  say('tr-drag', 'training', 'indirect', 'Lately you’ve had to drag yourself to sessions you used to look forward to.', [up('recovery-slow', 1), up('enjoyment-low', 1)], { askIf: 'trains' }),
  ask('tr-easy-week', 'training', 'indirect', 'After an easier week of training, how do you feel?', [
    ['Much fresher', up('fixed-by-rest-week', 3)],
    ['A bit better', up('fixed-by-rest-week', 1)],
    ['No different', dn('fixed-by-rest-week')],
    ['I don’t really take easier weeks', up('training-load', 1)],
  ], { askIf: 'trains', splits: ['tired', 'aches', 'strength'] }),
  say('tr-rest-day', 'training', 'flipped', 'You take at least one full rest day every week.', [dn('training-load', 1), dn('recovery-slow', 1)], { askIf: 'trains' }),
  ask('tr-salt', 'training', 'indirect', 'After a long or hot session, are there white salt marks on your kit or cap?', [
    ['Never', dn('sweat-heavy')],
    ['Sometimes', up('sweat-heavy', 1)],
    ['Usually', up('sweat-heavy', 3)],
  ], { askIf: 'trains', splits: ['cramps'] }),
  ask('tr-sweat', 'training', 'direct', 'Compared with others, how much do you sweat when you train?', [
    ['Less than most', dn('sweat-heavy')],
    ['About the same'],
    ['Much more', up('sweat-heavy')],
  ], { askIf: 'trains' }),
  say('tr-barely-sweat', 'training', 'flipped', 'You barely sweat, even in long sessions.', [dn('sweat-heavy')], { askIf: 'trains' }),
  say('tr-heat', 'training', 'indirect', 'Most weeks you train in the heat or in a hot gym.', [up('sweat-heavy')], { askIf: 'trains' }),
  ask('tr-length', 'training', 'direct', 'How long is a typical session?', [
    ['Under 45 minutes', dn('sweat-heavy', 1)],
    ['45 to 90 minutes'],
    ['Over 90 minutes', up('sweat-heavy'), up('training-load', 1)],
  ], { askIf: 'trains' }),
  ask('tr-cramp', 'training', 'direct', 'How often do you get cramp during or after training?', [
    ['Never', dn('cramps')],
    ['Now and then', up('cramps', 1)],
    ['Often', up('cramps', 3)],
  ], { askIf: 'trains' }),
  say('tr-cramp-late', 'training', 'indirect', 'Cramp tends to come late in long sessions, not at the start.', [up('cramps', 1), up('sweat-heavy', 1)], { askIf: 'trains', splits: ['cramps'] }),
  ask('tr-before', 'training', 'direct', 'What do you usually have in the two hours before training?', [
    ['A proper meal or snack', dn('trains-fasted', 3)],
    ['Just a coffee or pre-workout', up('trains-fasted'), up('caffeine-reliant', 1)],
    ['Nothing', up('trains-fasted', 3)],
  ], { askIf: 'trains', splits: ['cramps'] }),
  say('tr-steam', 'training', 'indirect', 'You often run out of steam halfway through a session.', [up('trains-fasted', 1), up('meal-dependent', 1), up('recovery-slow', 1)], { askIf: 'trains' }),
  say('tr-weekend', 'training', 'indirect', 'Most of your exercise happens at the weekend.', [up('weekend-spikes')], { askIf: 'trains' }),
  ask('tr-when-active', 'training', 'direct', 'When does most of your exercise happen?', [
    ['Spread through the week', dn('weekend-spikes')],
    ['About half and half', dn('weekend-spikes', 1)],
    ['Mostly at weekends', up('weekend-spikes', 3)],
  ], { askIf: 'trains' }),

  /* ── Joints & mobility ──────────────────────────────────────────────── */
  ask('jt-first-thing', 'joints', 'direct', 'How do your joints feel when you first get up?', [
    ['Fine', dn('stiff-mornings')],
    ['A bit stiff for a few minutes', up('stiff-mornings', 1)],
    ['Stiff for half an hour or more', up('stiff-mornings', 3)],
  ]),
  say('jt-moving-easily', 'joints', 'flipped', 'You’re up and moving easily first thing.', [dn('stiff-mornings')]),
  ask('jt-sofa', 'joints', 'indirect', 'Getting up after an hour on the sofa, you…', [
    ['Just get up', dn('stiff-mornings', 1), dn('joint-aches', 1)],
    ['Need a second', up('stiff-mornings', 1)],
    ['Make a noise about it', up('stiff-mornings'), up('joint-aches', 1)],
  ]),
  say('jt-eases', 'joints', 'indirect', 'Your aches ease off once you get moving.', [up('stiff-mornings')], { splits: ['aches'] }),
  ask('jt-sitting', 'joints', 'direct', 'On a workday, how many hours do you spend sitting?', [
    ['Under 4', dn('sitting-long')],
    ['4 to 8', up('sitting-long', 1)],
    ['Over 8', up('sitting-long', 3)],
  ]),
  ask('jt-steps', 'joints', 'direct', 'How many steps do you average a day, if you know?', [
    ['Under 5,000', up('sitting-long')],
    ['5,000 to 10,000'],
    ['Over 10,000', dn('sitting-long')],
    ['No idea'],
  ]),
  say('jt-stiff-desk', 'joints', 'indirect', 'You feel stiffer after a long stretch at your desk than after exercise.', [up('sitting-long'), up('joint-aches', 1)], { splits: ['aches'] }),
  ask('jt-everyday', 'joints', 'direct', 'Compared with a few years ago, stairs, heavy bags and jars are…', [
    ['No different', dn('getting-about-harder')],
    ['A bit harder', up('getting-about-harder', 1)],
    ['Noticeably harder', up('getting-about-harder', 3)],
  ]),
  say('jt-floor', 'joints', 'indirect', 'Getting up off the floor takes a hand, or a bit of effort, these days.', [up('getting-about-harder')]),

  /* ── Digestion ──────────────────────────────────────────────────────── */
  ask('dg-after-meals', 'digestion', 'direct', 'How often do you feel bloated or uncomfortable after eating?', [
    ['Rarely', dn('gut-uncomfortable')],
    ['Sometimes', up('gut-uncomfortable', 1)],
    ['Most days', up('gut-uncomfortable', 3)],
  ]),
  say('dg-settled', 'digestion', 'flipped', 'Your stomach feels settled after most meals.', [dn('gut-uncomfortable')], { splits: ['digestion'] }),
  say('dg-too-full', 'digestion', 'indirect', 'After a normal-sized meal, you often feel uncomfortably full.', [up('gut-uncomfortable')], { splits: ['digestion'] }),
  say('dg-stress', 'digestion', 'indirect', 'Your stomach is the first thing to play up when you’re stressed.', [up('gut-uncomfortable', 1), up('switch-off-hard', 1)], { splits: ['digestion'] }),
  ask('dg-regular', 'digestion', 'direct', 'How often do you usually have a bowel movement?', [
    ['Every day or so', dn('irregular')],
    ['Every two or three days', up('irregular')],
    ['Less often than that', up('irregular', 3)],
    RATHER_NOT,
  ], { sensitive: true }),
  say('dg-clockwork', 'digestion', 'flipped', 'Your digestion runs like clockwork.', [dn('irregular')]),
  say('dg-fibre', 'digestion', 'flipped', 'Most days you have wholegrains, beans or plenty of veg.', [dn('plants-few'), dn('irregular', 1)]),
  ask('dg-lunch-where', 'digestion', 'indirect', 'Where do you usually eat lunch?', [
    ['At a table, away from work', dn('eats-fast')],
    ['At my desk', up('eats-fast'), up('sitting-long', 1)],
    ['On the go', up('eats-fast', 3), up('meal-gaps', 1)],
    ['I usually skip it', up('meal-gaps', 3)],
  ], { splits: ['digestion'] }),
  ask('dg-meal-time', 'digestion', 'direct', 'How long does a typical meal take you?', [
    ['Over 20 minutes', dn('eats-fast')],
    ['10 to 20 minutes'],
    ['Under 10 minutes', up('eats-fast', 3)],
  ]),
  say('dg-take-time', 'digestion', 'flipped', 'You usually sit down and take your time over meals.', [dn('eats-fast')]),

  /* ── Skin, hair & nails ─────────────────────────────────────────────── */
  ask('sk-noticed', 'skin', 'indirect', 'Lately, have you noticed either of these?', [
    ['Skin that feels dry or tight', up('skin-dry')],
    ['Nails splitting or hair breaking', up('nails-weak')],
    ['Both', up('skin-dry'), up('nails-weak')],
    ['Neither', dn('skin-dry', 1), dn('nails-weak', 1)],
  ], { splits: ['skin'] }),
  ask('sk-skin', 'skin', 'indirect', 'By the end of the day, your skin and lips feel…', [
    ['Comfortable', dn('skin-dry')],
    ['A bit dry', up('skin-dry', 1)],
    ['Tight and dry', up('skin-dry', 3)],
  ]),
  say('sk-winter', 'skin', 'indirect', 'Your skin gets noticeably drier in winter.', [up('skin-dry', 1), up('winter-worse', 1)]),
  say('sk-no-cream', 'skin', 'flipped', 'Your skin feels comfortable without much moisturiser.', [dn('skin-dry')]),
  ask('sk-nails', 'skin', 'direct', 'Lately, have your nails been splitting or your hair breaking more than usual?', [
    ['No', dn('nails-weak')],
    ['A little', up('nails-weak', 1)],
    ['Yes, noticeably', up('nails-weak', 3)],
  ], { splits: ['skin'] }),
  say('sk-strong-nails', 'skin', 'flipped', 'Your nails are strong and rarely split.', [dn('nails-weak')]),

  /* ── Focus & memory ─────────────────────────────────────────────────── */
  ask('fo-reread', 'focus', 'indirect', 'How often do you read the same paragraph twice because your mind wandered?', [
    ['Rarely', dn('focus-low')],
    ['Sometimes', up('focus-low', 1)],
    ['All the time', up('focus-low', 3)],
  ]),
  ask('fo-when-it-goes', 'focus', 'indirect', 'When your focus goes, what is it usually like?', [
    ['My mind wanders off', up('focus-low')],
    ['Foggy and slow', up('foggy')],
    ['Words and names slip away', up('foggy', 1)],
    ['It rarely goes', dn('focus-low', 1), dn('foggy', 1)],
  ], { splits: ['focus'] }),
  say('fo-hour', 'focus', 'flipped', 'You can usually focus on one thing for an hour without drifting.', [dn('focus-low')]),
  ask('fo-hardest', 'focus', 'indirect', 'When is it hardest to concentrate?', [
    ['First thing', up('morning-low')],
    ['Before lunch, when I’m hungry', up('meal-dependent'), up('fixed-by-food', 1)],
    ['Mid-afternoon', up('afternoon-dip')],
    ['Late afternoon, with a dull head', up('afternoon-headache'), up('fluids-low', 1)],
    ['All day, there’s too much going on', up('mental-load'), up('focus-low', 1)],
  ], { splits: ['focus'] }),
  say('fo-meetings', 'focus', 'indirect', 'Afternoon meetings are a struggle to stay sharp in.', [up('afternoon-dip'), up('focus-low', 1)]),
  ask('fo-room', 'focus', 'indirect', 'You walk into a room and forget why. How often does that happen?', [
    ['Rarely', dn('foggy')],
    ['Most weeks', up('foggy', 1)],
    ['Most days', up('foggy', 3)],
  ], { splits: ['focus'] }),
  say('fo-names', 'focus', 'indirect', 'Names and words are on the tip of your tongue more often than they used to be.', [up('foggy')]),
  say('fo-sharp-memory', 'focus', 'flipped', 'Your memory feels as sharp as it ever was.', [dn('foggy')]),
  ask('fo-phone-bed', 'focus', 'direct', 'How often are you on your phone in bed after 11pm?', [
    ['Rarely', dn('screens-late')],
    ['A few nights a week', up('screens-late', 1)],
    ['Most nights', up('screens-late', 3)],
  ], { splits: ['sleep'] }),
  say('fo-scroll', 'focus', 'indirect', 'You often scroll for longer than you meant to before sleeping.', [up('screens-late'), up('slow-to-drop-off', 1)]),
  say('fo-phone-out', 'focus', 'flipped', 'Your phone stays out of the bedroom at night.', [dn('screens-late')]),
  ask('fo-headache', 'focus', 'direct', 'How often do you get a dull headache in the late afternoon?', [
    ['Rarely', dn('afternoon-headache')],
    ['Sometimes', up('afternoon-headache', 1)],
    ['Most days', up('afternoon-headache', 3)],
  ]),
  ask('fo-screen-hours', 'focus', 'direct', 'Roughly how many hours a day are you looking at a screen, work included?', [
    ['Under 4', dn('sitting-long', 1)],
    ['4 to 8'],
    ['Over 8', up('sitting-long', 1), up('focus-low', 1)],
  ]),

  /* ── Daylight & seasons ─────────────────────────────────────────────── */
  ask('dl-workday', 'daylight', 'indirect', 'Where do you spend most of a workday?', [
    ['Outdoors', dn('sun-skin-low', 3)],
    ['Indoors, by a window', dn('sun-skin-low', 1)],
    ['Indoors, away from windows', up('sun-skin-low')],
    ['It varies'],
  ]),
  ask('dl-winter-sun', 'daylight', 'indirect', 'On a winter weekday, how often does sunlight reach your skin?', [
    ['Most days', dn('sun-skin-low')],
    ['Only at weekends', up('sun-skin-low')],
    ['Hardly ever', up('sun-skin-low', 3)],
  ], { splits: ['tired', 'ill'] }),
  ask('dl-outside-week', 'daylight', 'direct', 'In a normal week, how much time do you spend outside in daylight?', [
    ['Less than an hour', up('sun-skin-low', 3)],
    ['A few hours', up('sun-skin-low', 1)],
    ['A good while most days', dn('sun-skin-low')],
  ]),
  ask('dl-lunch-outside', 'daylight', 'indirect', 'How often do you get outside at lunchtime?', [
    ['Most days', dn('sun-skin-low')],
    ['Once or twice a week', up('sun-skin-low', 1)],
    ['Hardly ever', up('sun-skin-low')],
  ]),
  say('dl-dark-commute', 'daylight', 'indirect', 'In winter it’s dark when you start work and dark when you finish.', [up('sun-skin-low'), up('winter-worse', 1)]),
  say('dl-outside-lots', 'daylight', 'flipped', 'You’re outside in daylight for a good while most days.', [dn('sun-skin-low')]),
  ask('dl-season', 'daylight', 'indirect', 'From October to March, compared with summer, how do you feel?', [
    ['Much the same', dn('winter-worse', 3)],
    ['A bit lower', up('winter-worse', 1)],
    ['Noticeably worse', up('winter-worse', 3)],
  ], { splits: ['tired', 'mood'] }),
  say('dl-clocks', 'daylight', 'indirect', 'You notice a dip in energy when the clocks go back.', [up('winter-worse')], { splits: ['tired'] }),
  say('dl-winter-same', 'daylight', 'flipped', 'Winter doesn’t change how you feel much.', [dn('winter-worse')]),
  ask('dl-last-summer', 'daylight', 'indirect', 'Think back to last summer. Compared with now, were you…', [
    ['Much the same', dn('fixed-by-sun')],
    ['Noticeably brighter', up('fixed-by-sun', 3)],
    ['Worse, if anything', dn('fixed-by-sun')],
  ], { splits: ['tired', 'mood'] }),
  say('dl-sunny-break', 'daylight', 'indirect', 'A few days somewhere sunny makes a real difference to how you feel.', [up('fixed-by-sun', 3)], { splits: ['tired', 'mood'] }),
  ask('dl-sun-or-rest', 'daylight', 'indirect', 'Which helps you more: a week somewhere sunny, or a week at home doing nothing?', [
    ['Somewhere sunny, easily', up('fixed-by-sun', 3), dn('fixed-by-time-off', 1)],
    ['A week of doing nothing', up('fixed-by-time-off'), up('fixed-by-lie-in', 1)],
    ['Both about the same'],
    ['Neither really helps', up('fixed-by-nothing')],
  ], { splits: ['tired', 'mood'] }),

  /* ── Life stage ─────────────────────────────────────────────────────── */
  ask('ls-shifts', 'life-stage', 'direct', 'Do you work shifts?', [
    ['No', dn('shift-work', 3)],
    ['Now and then', up('shift-work', 1)],
    ['Yes, including nights', up('shift-work', 3)],
    ['Yes, changing earlies and lates', up('shift-work', 3)],
  ]),
  say('ls-hours-change', 'life-stage', 'direct', 'Your working hours change from one week to the next.', [up('shift-work')]),
  say('ls-sleep-varies', 'life-stage', 'indirect', 'Your sleep times change a lot from one week to the next.', [up('shift-work', 1), up('sleep-debt', 1)]),
  ask('ls-stairs', 'life-stage', 'direct', 'Two flights of stairs at a normal pace leave you…', [
    ['Fine', dn('puffed-on-stairs')],
    ['A little out of breath'],
    ['Much more out of breath than I’d expect', up('puffed-on-stairs', 3)],
    RATHER_NOT,
  ], { sensitive: true, splits: ['tired'] }),
  ask('ls-brisk-walk', 'life-stage', 'indirect', 'Walking briskly with friends, you…', [
    ['Keep up easily', dn('puffed-on-stairs')],
    ['Keep up, but it’s an effort', up('puffed-on-stairs', 1)],
    ['Fall behind, out of breath', up('puffed-on-stairs')],
    RATHER_NOT,
  ], { sensitive: true, splits: ['tired'] }),
  say('ls-talk-uphill', 'life-stage', 'flipped', 'You can hold a conversation while walking uphill.', [dn('puffed-on-stairs')], { splits: ['tired'] }),
  ask('ls-periods', 'life-stage', 'direct', 'Are your periods heavy enough that you plan around them?', [
    ['No', dn('periods-heavy')],
    ['Sometimes', up('periods-heavy', 1)],
    ['Yes', up('periods-heavy', 3)],
    ['This doesn’t apply to me'],
    RATHER_NOT,
  ], { sensitive: true, askIf: 'female-under-55' }),
  ask('ls-period-energy', 'life-stage', 'indirect', 'Around your period, how’s your energy?', [
    ['Much the same', dn('periods-heavy', 1)],
    ['A bit lower'],
    ['Wiped out for a few days', up('periods-heavy', 1), up('tired-most-days', 1)],
    ['This doesn’t apply to me'],
    RATHER_NOT,
  ], { sensitive: true, askIf: 'female-under-55' }),
  ask('ls-menopause', 'life-stage', 'direct', 'Are you going through, or past, the menopause?', [
    ['No', dn('menopause')],
    ['I think it’s starting', up('menopause', 1)],
    ['Yes', up('menopause', 3)],
    RATHER_NOT,
  ], { sensitive: true, askIf: 'female-40-plus' }),
  ask('ls-night-sweats', 'life-stage', 'direct', 'Have hot flushes or night sweats been waking you up?', [
    ['No', dn('menopause', 1)],
    ['Now and then', up('menopause', 1), up('sleep-broken', 1)],
    ['Often', up('menopause'), up('sleep-broken')],
    RATHER_NOT,
  ], { sensitive: true, askIf: 'female-40-plus', splits: ['sleep'] }),
]

export const QUESTION_BY_ID = Object.fromEntries(QUESTIONS.map((q) => [q.id, q])) as Record<string, QuestionDef>

/**
 * The traits: what Amp is really measuring underneath the questions.
 *
 * Each builds up from several answers (asked), or is read straight from a core
 * answer (measured). The "fixes" traits record what makes things better, the
 * strongest evidence there is for telling lookalikes apart: a lie-in fixes
 * sleep debt, not low sunlight.
 */

import type { TraitDef } from './types'

export const TRAITS = [
  /* ── Energy & sleep ─────────────────────────────────────────────────── */
  { id: 'sleep-short', area: 'energy-sleep', label: 'Short nights', means: 'Under 7 hours most nights.', source: 'measured', measuredFrom: 'sleep window' },
  { id: 'sleep-debt', area: 'energy-sleep', label: 'Weekday sleep debt', means: 'Sleeps much longer when free; wakes with the snooze button.', source: 'asked' },
  { id: 'sleep-broken', area: 'energy-sleep', label: 'Broken sleep', means: 'Wakes in the night and lies awake.', source: 'asked' },
  { id: 'slow-to-drop-off', area: 'energy-sleep', label: 'Slow to drop off', means: 'Takes a long while to fall asleep.', source: 'asked' },
  { id: 'body-clock-late', area: 'energy-sleep', label: 'Evening body clock', means: 'Naturally at their best late in the day.', source: 'asked' },
  { id: 'early-schedule', area: 'energy-sleep', label: 'Early starts', means: 'An alarm well before they’d naturally wake.', source: 'asked' },
  { id: 'morning-low', area: 'energy-sleep', label: 'Slow mornings', means: 'Groggy for a long while after waking.', source: 'asked' },
  { id: 'afternoon-dip', area: 'energy-sleep', label: 'Afternoon dip', means: 'Energy drops noticeably after lunch.', source: 'measured', measuredFrom: 'energy and the day curve' },
  { id: 'nod-off', area: 'energy-sleep', label: 'Nods off in quiet moments', means: 'Could fall asleep sitting somewhere quiet in the day.', source: 'asked' },
  { id: 'evening-wired', area: 'energy-sleep', label: 'Wired at night', means: 'Tired all day, wide awake at bedtime.', source: 'asked' },
  { id: 'tired-most-days', area: 'energy-sleep', label: 'Tired most days', means: 'Tiredness is the norm, not the exception.', source: 'asked' },

  /* ── Mood & stress ──────────────────────────────────────────────────── */
  { id: 'mental-load', area: 'mood-stress', label: 'A lot on your mind', means: 'Too many tabs open in your head.', source: 'asked' },
  { id: 'switch-off-hard', area: 'mood-stress', label: 'Hard to switch off', means: 'Even on holiday, the head keeps going.', source: 'asked' },
  { id: 'tension', area: 'mood-stress', label: 'Tension in the body', means: 'Shoulders or jaw tight by the end of the day.', source: 'asked' },
  { id: 'short-fuse', area: 'mood-stress', label: 'Short fuse', means: 'Little things get under your skin.', source: 'asked' },
  { id: 'enjoyment-low', area: 'mood-stress', label: 'Less time for fun', means: 'Can’t remember the last thing done just for fun.', source: 'asked' },
  { id: 'low-days', area: 'mood-stress', label: 'Flat days', means: 'Most days feel flat, and have for a while.', source: 'asked', sensitive: true },
  { id: 'busy-spell-crash', area: 'mood-stress', label: 'Crash after busy spells', means: 'Ill or wiped out once a busy patch ends.', source: 'asked' },

  /* ── Getting ill ────────────────────────────────────────────────────── */
  { id: 'ill-often', area: 'getting-ill', label: 'Catches a lot', means: 'Three or more colds or bugs a year.', source: 'asked' },
  { id: 'slow-bounce', area: 'getting-ill', label: 'Slow to shake things off', means: 'A cold hangs around for a week or more.', source: 'asked' },
  { id: 'ill-winter', area: 'getting-ill', label: 'Ill mostly in winter', means: 'Colds and bugs cluster from October to March.', source: 'asked' },
  { id: 'ill-after-training', area: 'getting-ill', label: 'Ill after hard training', means: 'Comes down with something after a big block or event.', source: 'asked' },

  /* ── Food ───────────────────────────────────────────────────────────── */
  { id: 'meal-gaps', area: 'food', label: 'Long gaps between meals', means: 'Skips or delays meals; little until the main one.', source: 'asked' },
  { id: 'meal-dependent', area: 'food', label: 'Energy rides on meals', means: 'Shaky or snappy when a meal is late.', source: 'asked' },
  { id: 'protein-low', area: 'food', label: 'Protein below your range', means: 'The meal-by-meal count falls short of their range.', source: 'measured', measuredFrom: 'the protein check' },
  { id: 'plants-few', area: 'food', label: 'Few different plants', means: 'Under about 15 different plants a week.', source: 'asked' },
  { id: 'plant-based', area: 'food', label: 'Plant-based', means: 'No meat, fish, eggs or dairy most weeks.', source: 'measured', measuredFrom: 'the plate' },
  { id: 'no-oily-fish', area: 'food', label: 'No oily fish', means: 'Oily fish less than once a week.', source: 'measured', measuredFrom: 'the plate' },
  { id: 'eating-less', area: 'food', label: 'Eating less than before', means: 'Smaller meals than they used to have, including on weight-loss medication.', source: 'asked' },
  { id: 'sweet-cravings', area: 'food', label: 'Sweet cravings', means: 'Reaches for something sweet mid-afternoon.', source: 'asked' },
  { id: 'evening-graze', area: 'food', label: 'Evening grazing', means: 'Raids the fridge after dinner.', source: 'asked' },

  /* ── Drinks & caffeine ──────────────────────────────────────────────── */
  { id: 'caffeine-high', area: 'drinks', label: 'Plenty of caffeine', means: 'Four or more caffeinated drinks a day.', source: 'measured', measuredFrom: 'the cup counter' },
  { id: 'caffeine-late', area: 'drinks', label: 'Caffeine late in the day', means: 'Caffeine within about 8 hours of bed.', source: 'measured', measuredFrom: 'the cup counter and sleep window' },
  { id: 'caffeine-reliant', area: 'drinks', label: 'Runs on caffeine', means: 'Rough without the morning coffee.', source: 'asked' },
  { id: 'caffeine-sensitive', area: 'drinks', label: 'Sensitive to caffeine', means: 'A 4pm coffee would keep them up.', source: 'asked' },
  { id: 'fluids-low', area: 'drinks', label: 'Not drinking enough', means: 'Forgets to drink; dark wee by the afternoon.', source: 'asked' },
  { id: 'alcohol-evenings', area: 'drinks', label: 'A drink most evenings', means: 'Alcohol on most evenings of the week.', source: 'asked' },

  /* ── Training & recovery ────────────────────────────────────────────── */
  { id: 'training-load', area: 'training', label: 'Heavy training load', means: 'Four or more sessions a week, or most of them hard.', source: 'measured', measuredFrom: 'the training week' },
  { id: 'recovery-slow', area: 'training', label: 'Slow recovery', means: 'Sore for days; sessions feel harder than they should.', source: 'asked' },
  { id: 'sweat-heavy', area: 'training', label: 'Heavy sweater', means: 'Long or hot sessions; white salt marks on kit.', source: 'asked' },
  { id: 'cramps', area: 'training', label: 'Cramps', means: 'Cramp in or after sessions.', source: 'asked' },
  { id: 'trains-fasted', area: 'training', label: 'Trains on empty', means: 'Nothing, or only coffee, before training.', source: 'asked' },
  { id: 'weekend-spikes', area: 'training', label: 'Big weekend efforts', means: 'Quiet in the week, then all out at the weekend.', source: 'measured', measuredFrom: 'the training week' },
  { id: 'strength-goal', area: 'training', label: 'Building muscle or strength', means: 'Training is for size or strength.', source: 'measured', measuredFrom: 'the aim' },

  /* ── Joints & mobility ──────────────────────────────────────────────── */
  { id: 'stiff-mornings', area: 'joints', label: 'Stiff first thing', means: 'Stiff on waking, easier once moving.', source: 'asked' },
  { id: 'sitting-long', area: 'joints', label: 'Sits a lot', means: 'Sitting for most of the day.', source: 'asked' },
  { id: 'joint-aches', area: 'joints', label: 'Achy joints', means: 'Knees, hips or back that niggle.', source: 'measured', measuredFrom: 'the body map' },
  { id: 'getting-about-harder', area: 'joints', label: 'Everyday things getting harder', means: 'Stairs, bags and jars harder than they were.', source: 'measured', measuredFrom: 'what’s got harder' },

  /* ── Digestion ──────────────────────────────────────────────────────── */
  { id: 'gut-uncomfortable', area: 'digestion', label: 'Uncomfortable after meals', means: 'Bloated or uncomfortable after eating.', source: 'asked' },
  { id: 'irregular', area: 'digestion', label: 'Not very regular', means: 'Days between trips to the loo.', source: 'asked' },
  { id: 'eats-fast', area: 'digestion', label: 'Eats on the go', means: 'Meals at the desk or in a rush.', source: 'asked' },

  /* ── Skin, hair & nails ─────────────────────────────────────────────── */
  { id: 'skin-dry', area: 'skin', label: 'Dry skin', means: 'Skin and lips feel tight and dry by the evening.', source: 'asked' },
  { id: 'nails-weak', area: 'skin', label: 'Nails and hair breaking', means: 'Nails split or hair breaks more than it did.', source: 'asked' },

  /* ── Focus & memory ─────────────────────────────────────────────────── */
  { id: 'focus-low', area: 'focus', label: 'Hard to concentrate', means: 'Reads the same line three times.', source: 'asked' },
  { id: 'foggy', area: 'focus', label: 'Foggier than before', means: 'Names, keys, losing the thread more than they used to.', source: 'asked' },
  { id: 'screens-late', area: 'focus', label: 'Screens late at night', means: 'Phone in bed, scrolling after midnight.', source: 'asked' },
  { id: 'afternoon-headache', area: 'focus', label: 'Late-afternoon headaches', means: 'A dull head by 4pm.', source: 'asked' },

  /* ── Daylight & seasons ─────────────────────────────────────────────── */
  { id: 'sun-skin-low', area: 'daylight', label: 'Little sun on your skin', means: 'Indoors most of the day; sun rarely reaches the skin.', source: 'measured', measuredFrom: 'the daylight answer' },
  { id: 'winter-worse', area: 'daylight', label: 'Worse in winter', means: 'Noticeably worse from October to March.', source: 'asked' },

  /* ── Life stage ─────────────────────────────────────────────────────── */
  { id: 'age-older', area: 'life-stage', label: '55 or over', means: 'Age band 55 or over.', source: 'measured', measuredFrom: 'about you' },
  { id: 'periods-heavy', area: 'life-stage', label: 'Heavy periods', means: 'Periods heavy enough to plan around.', source: 'asked', sensitive: true },
  { id: 'menopause', area: 'life-stage', label: 'Menopause changes', means: 'Going through, or through, the menopause.', source: 'asked', sensitive: true },
  { id: 'shift-work', area: 'life-stage', label: 'Shift work', means: 'Shifts that move their sleep about.', source: 'asked' },
  { id: 'puffed-on-stairs', area: 'life-stage', label: 'Puffed on the stairs', means: 'Out of breath on stairs more than they’d expect.', source: 'asked', sensitive: true },

  /* ── What fixes it: the tell-apart traits ───────────────────────────── */
  { id: 'fixed-by-lie-in', area: 'energy-sleep', label: 'A lie-in fixes it', means: 'Two good nights and they’re a new person.', source: 'asked', fixes: true },
  { id: 'fixed-by-food', area: 'food', label: 'Eating fixes it', means: 'Perks up within half an hour of eating.', source: 'asked', fixes: true },
  { id: 'fixed-by-sun', area: 'daylight', label: 'Sunshine fixes it', means: 'Brighter after a sunny holiday or in summer.', source: 'asked', fixes: true },
  { id: 'fixed-by-time-off', area: 'mood-stress', label: 'Only days off fix it', means: 'Feels human again a few days into a break, not before.', source: 'asked', fixes: true },
  { id: 'fixed-by-rest-week', area: 'training', label: 'An easy week fixes it', means: 'A lighter training week and it lifts.', source: 'asked', fixes: true },
  { id: 'fixed-by-water', area: 'drinks', label: 'Water fixes it', means: 'A couple of glasses of water and the head clears.', source: 'asked', fixes: true },
  { id: 'fixed-by-nothing', area: 'energy-sleep', label: 'Nothing seems to help', means: 'Sleep, food, sun and rest all make little difference.', source: 'asked', fixes: true },
] as const satisfies readonly TraitDef[]

export type TraitId = (typeof TRAITS)[number]['id']

export const TRAIT_BY_ID: Record<TraitId, TraitDef> = Object.fromEntries(TRAITS.map((t) => [t.id, t])) as Record<TraitId, TraitDef>

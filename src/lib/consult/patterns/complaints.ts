/**
 * Lookalikes: what people come in feeling, and the pairs of causes that look
 * most alike from the outside, with the traits that tell them apart.
 *
 * Which patterns belong to a complaint comes from the patterns themselves
 * (`complaints` on each); this file adds the pairs that need a tie-breaker.
 * A tell is a trait at one end pointing at one of the pair: "a lie-in fixes
 * it" points at short on sleep, not low sunlight. These become the questions
 * the engine switches to when both of a pair are leading.
 */

import type { ComplaintDef, Cue } from './types'
import type { TraitId } from './traits'
import type { PatternId } from './patterns'

type Tell = Cue<TraitId> & { points: PatternId }
const to = (points: PatternId, trait: TraitId, high = true): Tell => ({ trait, high, points })

export const COMPLAINTS: ComplaintDef<TraitId, PatternId>[] = [
  {
    id: 'tired',
    label: 'Tired most of the time',
    pairs: [
      {
        a: 'low-sunlight',
        b: 'short-on-sleep',
        tells: [
          to('short-on-sleep', 'fixed-by-lie-in'),
          to('low-sunlight', 'fixed-by-lie-in', false),
          to('low-sunlight', 'winter-worse'),
          to('low-sunlight', 'fixed-by-sun'),
          to('short-on-sleep', 'sleep-debt'),
          to('short-on-sleep', 'nod-off'),
        ],
      },
      {
        a: 'short-on-sleep',
        b: 'always-on',
        tells: [
          to('short-on-sleep', 'fixed-by-lie-in'),
          to('always-on', 'fixed-by-time-off'),
          to('always-on', 'switch-off-hard'),
          to('always-on', 'mental-load'),
          to('short-on-sleep', 'nod-off'),
        ],
      },
      {
        a: 'short-on-sleep',
        b: 'running-on-empty',
        tells: [
          to('running-on-empty', 'fixed-by-food'),
          to('short-on-sleep', 'fixed-by-lie-in'),
          to('running-on-empty', 'meal-dependent'),
          to('short-on-sleep', 'nod-off'),
        ],
      },
      {
        a: 'running-on-empty',
        b: 'caffeine-rollercoaster',
        tells: [
          to('running-on-empty', 'fixed-by-food'),
          to('running-on-empty', 'meal-dependent'),
          to('caffeine-rollercoaster', 'caffeine-reliant'),
          to('caffeine-rollercoaster', 'caffeine-high'),
        ],
      },
      {
        a: 'running-on-empty',
        b: 'after-lunch-dip',
        tells: [
          to('running-on-empty', 'fixed-by-food'),
          to('running-on-empty', 'meal-dependent'),
          to('after-lunch-dip', 'meal-dependent', false),
          to('after-lunch-dip', 'tired-most-days', false),
        ],
      },
      {
        a: 'overreaching',
        b: 'short-on-sleep',
        tells: [
          to('overreaching', 'fixed-by-rest-week'),
          to('overreaching', 'ill-after-training'),
          to('short-on-sleep', 'fixed-by-lie-in'),
          to('short-on-sleep', 'sleep-debt'),
        ],
      },
      {
        a: 'low-sunlight',
        b: 'always-on',
        tells: [
          to('low-sunlight', 'winter-worse'),
          to('low-sunlight', 'fixed-by-sun'),
          to('always-on', 'fixed-by-time-off'),
          to('always-on', 'mental-load'),
        ],
      },
      {
        a: 'iron-check',
        b: 'low-sunlight',
        tells: [
          to('iron-check', 'puffed-on-stairs'),
          to('iron-check', 'fixed-by-nothing'),
          to('low-sunlight', 'fixed-by-sun'),
          to('low-sunlight', 'winter-worse'),
        ],
      },
      {
        a: 'iron-check',
        b: 'short-on-sleep',
        tells: [
          to('iron-check', 'puffed-on-stairs'),
          to('iron-check', 'fixed-by-nothing'),
          to('short-on-sleep', 'fixed-by-lie-in'),
          to('short-on-sleep', 'nod-off'),
        ],
      },
      {
        a: 'owl-on-early-alarm',
        b: 'short-on-sleep',
        // An owl is groggy in the morning and flying by evening; someone short
        // on sleep flags all day, the afternoon included.
        tells: [
          to('owl-on-early-alarm', 'body-clock-late'),
          to('owl-on-early-alarm', 'nod-off', false),
          to('short-on-sleep', 'nod-off'),
          to('short-on-sleep', 'afternoon-dip'),
        ],
      },
    ],
  },
  {
    id: 'mood',
    label: 'Flat, or a short fuse',
    pairs: [
      {
        a: 'low-sunlight',
        b: 'flat-patch',
        tells: [
          to('low-sunlight', 'winter-worse'),
          to('low-sunlight', 'fixed-by-sun'),
          to('flat-patch', 'low-days'),
          to('flat-patch', 'fixed-by-nothing'),
        ],
      },
      {
        a: 'running-on-empty',
        b: 'short-on-sleep',
        tells: [
          to('running-on-empty', 'fixed-by-food'),
          to('running-on-empty', 'meal-dependent'),
          to('short-on-sleep', 'fixed-by-lie-in'),
          to('short-on-sleep', 'sleep-debt'),
        ],
      },
      {
        a: 'always-on',
        b: 'overreaching',
        tells: [
          to('always-on', 'mental-load'),
          to('always-on', 'fixed-by-time-off'),
          to('overreaching', 'fixed-by-rest-week'),
          to('overreaching', 'training-load'),
        ],
      },
    ],
  },
  {
    id: 'aches',
    label: 'Aches and stiffness',
    pairs: [
      {
        a: 'overreaching',
        b: 'desk-bound',
        tells: [
          to('overreaching', 'recovery-slow'),
          to('overreaching', 'fixed-by-rest-week'),
          to('desk-bound', 'sitting-long'),
          to('desk-bound', 'tension'),
        ],
      },
      {
        a: 'stiff-starter',
        b: 'desk-bound',
        tells: [
          to('stiff-starter', 'stiff-mornings'),
          to('stiff-starter', 'age-older'),
          to('desk-bound', 'sitting-long'),
          to('desk-bound', 'afternoon-dip'),
        ],
      },
      {
        a: 'weekend-warrior',
        b: 'overreaching',
        tells: [
          to('weekend-warrior', 'weekend-spikes'),
          to('overreaching', 'training-load'),
          to('overreaching', 'ill-after-training'),
        ],
      },
      {
        a: 'low-sunlight',
        b: 'stiff-starter',
        tells: [
          to('low-sunlight', 'winter-worse'),
          to('low-sunlight', 'sun-skin-low'),
          to('stiff-starter', 'stiff-mornings'),
          to('stiff-starter', 'age-older'),
        ],
      },
    ],
  },
  {
    id: 'ill',
    label: 'Keep getting ill',
    pairs: [
      {
        a: 'always-on',
        b: 'overreaching',
        tells: [
          to('always-on', 'busy-spell-crash'),
          to('always-on', 'mental-load'),
          to('overreaching', 'ill-after-training'),
          to('overreaching', 'training-load'),
        ],
      },
      {
        a: 'low-sunlight',
        b: 'short-on-sleep',
        tells: [
          to('low-sunlight', 'ill-winter'),
          to('low-sunlight', 'sun-skin-low'),
          to('short-on-sleep', 'sleep-debt'),
          to('short-on-sleep', 'sleep-short'),
        ],
      },
    ],
  },
  {
    id: 'focus',
    label: 'Can’t concentrate',
    pairs: [
      {
        a: 'running-dry',
        b: 'running-on-empty',
        tells: [
          to('running-dry', 'fixed-by-water'),
          to('running-dry', 'afternoon-headache'),
          to('running-on-empty', 'fixed-by-food'),
          to('running-on-empty', 'meal-dependent'),
        ],
      },
      {
        a: 'caffeine-rollercoaster',
        b: 'short-on-sleep',
        // Both lean on coffee; only one is fixed by sleep.
        tells: [
          to('caffeine-rollercoaster', 'caffeine-high'),
          to('caffeine-rollercoaster', 'meal-gaps'),
          to('short-on-sleep', 'fixed-by-lie-in'),
          to('short-on-sleep', 'nod-off'),
        ],
      },
      {
        a: 'staying-sharp',
        b: 'always-on',
        tells: [
          to('staying-sharp', 'foggy'),
          to('staying-sharp', 'age-older'),
          to('always-on', 'mental-load'),
          to('always-on', 'fixed-by-time-off'),
        ],
      },
    ],
  },
  {
    id: 'cramps',
    label: 'Cramps and heavy legs',
    pairs: [
      {
        a: 'salty-sweater',
        b: 'running-dry',
        tells: [
          to('salty-sweater', 'sweat-heavy'),
          to('salty-sweater', 'training-load'),
          to('running-dry', 'fluids-low'),
          to('running-dry', 'fixed-by-water'),
        ],
      },
      {
        a: 'salty-sweater',
        b: 'running-on-empty',
        tells: [
          to('salty-sweater', 'sweat-heavy'),
          to('salty-sweater', 'cramps'),
          to('running-on-empty', 'trains-fasted'),
          to('running-on-empty', 'fixed-by-food'),
        ],
      },
    ],
  },
  {
    id: 'sleep',
    label: 'Trouble sleeping',
    pairs: [
      {
        a: 'wired-and-tired',
        b: 'always-on',
        tells: [
          to('wired-and-tired', 'caffeine-late'),
          to('wired-and-tired', 'screens-late'),
          to('always-on', 'mental-load'),
          to('always-on', 'switch-off-hard'),
        ],
      },
      {
        a: 'broken-nights',
        b: 'wired-and-tired',
        tells: [
          to('broken-nights', 'sleep-broken'),
          to('broken-nights', 'age-older'),
          to('wired-and-tired', 'slow-to-drop-off'),
          to('wired-and-tired', 'caffeine-late'),
        ],
      },
    ],
  },
  {
    id: 'digestion',
    label: 'Digestion grumbles',
    pairs: [
      {
        a: 'eating-on-the-go',
        b: 'always-on',
        tells: [
          to('eating-on-the-go', 'eats-fast'),
          to('eating-on-the-go', 'plants-few'),
          to('always-on', 'switch-off-hard'),
          to('always-on', 'fixed-by-time-off'),
        ],
      },
    ],
  },
  {
    id: 'skin',
    label: 'Skin, hair and nails',
    pairs: [
      {
        a: 'dry-and-tight',
        b: 'breaking-easily',
        tells: [
          to('dry-and-tight', 'skin-dry'),
          to('dry-and-tight', 'fluids-low'),
          to('breaking-easily', 'nails-weak'),
          to('breaking-easily', 'protein-low'),
        ],
      },
    ],
  },
  {
    id: 'strength',
    label: 'Not getting stronger',
    pairs: [
      {
        a: 'protein-short',
        b: 'overreaching',
        tells: [
          to('protein-short', 'protein-low'),
          to('protein-short', 'strength-goal'),
          to('overreaching', 'fixed-by-rest-week'),
          to('overreaching', 'ill-after-training'),
        ],
      },
    ],
  },
]

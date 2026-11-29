/**
 * The areas, the guidance the patterns rest on, the signposts to professional
 * help, and the habits each pattern points to.
 *
 * Sources are recognised bodies and published research, never our own view.
 * Signposts come before anything is sold, and a signpost pattern sells nothing.
 */

import type { Area, HabitRef, Signpost, Source } from './types'

export const AREAS: Area[] = [
  { id: 'energy-sleep', label: 'Energy & sleep', covers: 'How much, how well, your body clock' },
  { id: 'mood-stress', label: 'Mood & stress', covers: 'Load, switching off, your fuse, enjoyment' },
  { id: 'getting-ill', label: 'Getting ill', covers: 'How often, how long, when' },
  { id: 'food', label: 'Food', covers: 'Regularity, protein, plants, variety' },
  { id: 'drinks', label: 'Drinks & caffeine', covers: 'Fluids, caffeine, alcohol, timing' },
  { id: 'training', label: 'Training & recovery', covers: 'Load, soreness, sweat, strength' },
  { id: 'joints', label: 'Joints & mobility', covers: 'Stiffness, aches, getting about' },
  { id: 'digestion', label: 'Digestion', covers: 'Comfort, regularity, fibre' },
  { id: 'skin', label: 'Skin, hair & nails', covers: 'Dryness, breakage, the seasons' },
  { id: 'focus', label: 'Focus & memory', covers: 'Concentration, fog, screens' },
  { id: 'daylight', label: 'Daylight & seasons', covers: 'Outdoors, winter, sun on skin' },
  { id: 'life-stage', label: 'Life stage', covers: 'Age, periods, menopause, shifts' },
]

export const SOURCES: Source[] = [
  { id: 'nhs-sleep', label: 'NHS: How to get to sleep', url: 'https://www.nhs.uk/live-well/sleep-and-tiredness/how-to-get-to-sleep/' },
  { id: 'nhs-tired', label: 'NHS: Self-help tips to fight tiredness', url: 'https://www.nhs.uk/live-well/sleep-and-tiredness/self-help-tips-to-fight-fatigue/' },
  { id: 'nhs-tired-gp', label: 'NHS: Tiredness and fatigue', url: 'https://www.nhs.uk/symptoms/tiredness-and-fatigue/' },
  { id: 'nhs-vitd', label: 'NHS: Vitamin D', url: 'https://www.nhs.uk/conditions/vitamins-and-minerals/vitamin-d/' },
  { id: 'sacn-vitd', label: 'SACN: Vitamin D and Health (2016)' },
  { id: 'nhs-insomnia', label: 'NHS: Insomnia', url: 'https://www.nhs.uk/conditions/insomnia/' },
  { id: 'nhs-activity', label: 'NHS: Physical activity guidelines for adults', url: 'https://www.nhs.uk/live-well/exercise/physical-activity-guidelines-for-adults-aged-19-to-64/' },
  { id: 'nhs-older', label: 'NHS: Physical activity guidelines for older adults', url: 'https://www.nhs.uk/live-well/exercise/physical-activity-guidelines-older-adults/' },
  { id: 'nhs-flex', label: 'NHS: Flexibility exercises', url: 'https://www.nhs.uk/live-well/exercise/strength-and-flexibility-exercises/flexibility-exercises/' },
  { id: 'nhs-water', label: 'NHS: Water, drinks and your health', url: 'https://www.nhs.uk/live-well/eat-well/food-guidelines-and-food-labels/water-drinks-nutrition/' },
  { id: 'nhs-vegan', label: 'NHS: The vegan diet', url: 'https://www.nhs.uk/live-well/eat-well/how-to-eat-a-balanced-diet/the-vegan-diet/' },
  { id: 'nhs-fibre', label: 'NHS: How to get more fibre into your diet', url: 'https://www.nhs.uk/live-well/eat-well/digestive-health/how-to-get-more-fibre-into-your-diet/' },
  { id: 'nhs-fish', label: 'NHS: Fish and shellfish', url: 'https://www.nhs.uk/live-well/eat-well/food-types/fish-and-shellfish-nutrition/' },
  { id: 'nhs-cold', label: 'NHS: Common cold', url: 'https://www.nhs.uk/conditions/common-cold/' },
  { id: 'nhs-iron', label: 'NHS: Iron deficiency anaemia', url: 'https://www.nhs.uk/conditions/iron-deficiency-anaemia/' },
  { id: 'nhs-mind', label: 'NHS: Every Mind Matters', url: 'https://www.nhs.uk/every-mind-matters/' },
  { id: 'nhs-stress', label: 'NHS: Stress', url: 'https://www.nhs.uk/mental-health/feelings-symptoms-behaviours/feelings-and-symptoms/stress/' },
  { id: 'nhs-memory', label: 'NHS: Memory loss', url: 'https://www.nhs.uk/conditions/memory-loss-amnesia/' },
  { id: 'nhs-bowel', label: 'NHS: Bowel cancer symptoms', url: 'https://www.nhs.uk/conditions/bowel-cancer/symptoms/' },
  { id: 'nhs-menopause', label: 'NHS: Menopause', url: 'https://www.nhs.uk/conditions/menopause/' },
  { id: 'bnf-protein', label: 'British Nutrition Foundation: Protein', url: 'https://www.nutrition.org.uk/nutritional-information/protein/' },
  { id: 'morton-2018', label: 'Morton et al., British Journal of Sports Medicine, 2018 (protein and training)' },
  { id: 'issn-2017', label: 'ISSN position stand: protein and exercise, 2017' },
  { id: 'drake-2013', label: 'Drake et al., Journal of Clinical Sleep Medicine, 2013 (caffeine before bed)' },
  { id: 'wittmann-2006', label: 'Wittmann et al., Chronobiology International, 2006 (social jet lag)' },
  { id: 'horne-1976', label: 'Horne and Östberg, 1976 (morning and evening types)' },
  { id: 'monk-2005', label: 'Monk, Clinics in Sports Medicine, 2005 (the post-lunch dip)' },
  { id: 'acsm-2007', label: 'American College of Sports Medicine position stand: exercise and fluid replacement, 2007' },
  { id: 'meeusen-2013', label: 'Meeusen et al., European College of Sport Science consensus on overtraining, 2013' },
]

/**
 * Professional help, before anything else. A signpost is shown above the
 * stack, and nothing is sold on the strength of it.
 */
export const SIGNPOSTS: Signpost[] = [
  {
    id: 'gp-tired',
    when: 'Tired most days for weeks, and nothing they try fixes it',
    text: 'Tired most days for a few weeks, and nothing seems to help? That’s worth a chat with your GP.',
    source: 'nhs-tired-gp',
  },
  {
    id: 'nhs-mood',
    when: 'Flat or low most days for two weeks or more',
    text: 'Feeling low most days for a couple of weeks or more is worth talking about. Your GP can help, and Every Mind Matters has ideas for now. If you need to talk to someone today, Samaritans are on 116 123, any time.',
    source: 'nhs-mind',
  },
  {
    id: 'gp-iron',
    when: 'Their situation fits low iron, and they’re puffed on stairs or tired whatever they do',
    text: 'Only a blood test can tell whether iron is part of this. It’s worth asking your GP.',
    source: 'nhs-iron',
  },
  {
    id: 'gp-cold',
    when: 'Colds that hang around for three weeks or more',
    text: 'A cold that’s still there after three weeks is worth showing your GP.',
    source: 'nhs-cold',
  },
  {
    id: 'gp-gut',
    when: 'A change in their digestion that has lasted three weeks or more',
    text: 'A change in your digestion that’s lasted three weeks or more is worth a chat with your GP.',
    source: 'nhs-bowel',
  },
  {
    id: 'gp-sleep',
    when: 'Trouble sleeping most nights for three months or more',
    text: 'Trouble sleeping most nights for three months or more is worth talking to your GP about.',
    source: 'nhs-insomnia',
  },
  {
    id: 'gp-memory',
    when: 'Memory worries that are getting worse, or that others have noticed',
    text: 'If your memory is worrying you, or others have noticed, your GP is the right first stop.',
    source: 'nhs-memory',
  },
  {
    id: 'nhs-menopause',
    when: 'Menopause changes are part of the picture',
    text: 'Your GP or a pharmacist can talk you through what helps with menopause changes.',
    source: 'nhs-menopause',
  },
]

/**
 * The habits patterns point to. "live" ones are already approved in the
 * consult (`habits.ts`); "proposed" ones are new, and need approving before a
 * customer sees them.
 */
export const HABITS: HabitRef[] = [
  { id: 'lights-out', text: 'Lights out at the same time most nights, early enough for 7½ hours.', status: 'live', source: 'nhs-sleep' },
  { id: 'caffeine-cut-off', text: 'Last caffeine at least 8 hours before bed.', status: 'live', source: 'drake-2013' },
  { id: 'daylight', text: '20 minutes outside before noon, most days.', status: 'live', source: 'nhs-vitd' },
  { id: 'protein-breakfast', text: 'About 25g of protein at breakfast: eggs, Greek yoghurt or beans on toast.', status: 'live', source: 'bnf-protein' },
  { id: 'afternoon-walk', text: 'A 10-minute walk and a glass of water when the afternoon dip comes.', status: 'live', source: 'nhs-tired' },
  { id: 'fluids-around-training', text: 'Drink before, during and after long or hot sessions.', status: 'live', source: 'nhs-water' },
  { id: 'spread-the-week', text: 'Spread your activity through the week rather than saving it for the weekend.', status: 'live', source: 'nhs-activity' },
  { id: 'morning-mobility', text: 'Five minutes of gentle mobility first thing.', status: 'live', source: 'nhs-flex' },
  { id: 'walk-and-think', text: 'A daily walk without your phone, to give your head a break.', status: 'live', source: 'nhs-older' },
  { id: 'back-to-sleep', text: 'If you’re awake for 20 minutes, get up and do something calm until you’re sleepy.', status: 'live', source: 'nhs-insomnia' },
  { id: 'steady-wake-time', text: 'Keep weekend wake-ups within an hour of weekdays.', status: 'proposed', source: 'wittmann-2006' },
  { id: 'fuel-before-training', text: 'Eat something an hour or two before you train.', status: 'proposed', source: 'issn-2017' },
  { id: 'coffee-after-breakfast', text: 'Have your first coffee after breakfast, not instead of it.', status: 'proposed', source: 'nhs-tired' },
  { id: 'wind-down', text: 'Half an hour before bed with no work and no news: write tomorrow’s list, then put it away.', status: 'proposed', source: 'nhs-stress' },
  { id: 'easy-week', text: 'An easier week every four to six weeks of hard training.', status: 'proposed', source: 'meeusen-2013' },
  { id: 'water-with-meals', text: 'A glass of water with every meal, and one mid-afternoon.', status: 'proposed', source: 'nhs-water' },
  { id: 'strength-twice-weekly', text: 'Something that works your muscles on two days a week.', status: 'proposed', source: 'nhs-older' },
  { id: 'thirty-plants', text: 'Aim for more different plants each week: fruit, veg, beans, nuts, seeds and grains all count.', status: 'proposed', source: 'nhs-fibre' },
  { id: 'slow-meals', text: 'Sit down for meals, and take 15 minutes over them.', status: 'proposed', source: 'nhs-fibre' },
  { id: 'fortified-foods', text: 'Fortified foods every day for B12: some plant milks, cereals and yeast extract.', status: 'proposed', source: 'nhs-vegan' },
  { id: 'oily-fish-weekly', text: 'Oily fish once a week: salmon, mackerel, sardines or trout.', status: 'proposed', source: 'nhs-fish' },
  { id: 'anchor-sleep', text: 'On shift weeks, keep one block of sleep at the same time every day.', status: 'proposed', source: 'nhs-sleep' },
]

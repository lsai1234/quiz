import type { Goal } from '@/lib/types'

/**
 * The quick quiz's follow-ups for the everyday goals, asked on the goals step
 * under the goals they belong to. Moved here from the quiz so a goal's own
 * screen can count them (`lib/goals/landing.ts`): starting from that screen
 * skips "What's the main goal?" but still asks these.
 */
export interface WellbeingQuestion {
  id: string
  triggers: Goal[]
  serves: Goal[]
  question: string
  hint: string
  options: Array<{ id: string; label: string; sub?: string }>
}

export const WELLBEING_QUESTIONS: WellbeingQuestion[] = [
  {
    id: 'sleepQuality',
    triggers: ['sleep-better', 'less-stress'],
    serves: ['sleep-better', 'less-stress', 'recovery'],
    question: "How's your sleep at the moment?",
    hint: 'Getting off and staying asleep need different things',
    options: [
      { id: 'switch-off', label: 'Hard to switch off at night' },
      { id: 'wake-night', label: 'Wake up during the night' },
      { id: 'wake-tired', label: 'Sleep enough, still wake tired' },
      { id: 'fine',       label: "Sleep's fine, actually" },
    ],
  },
  {
    id: 'stressPattern',
    triggers: ['less-stress', 'focus'],
    serves: ['less-stress', 'focus', 'energy'],
    question: 'When does it hit you hardest?',
    hint: 'When it lands tells us more than how bad it is',
    options: [
      { id: 'morning-fog',     label: 'Morning fog — slow to get going' },
      { id: 'afternoon-crash', label: 'Afternoon crash' },
      { id: 'evening-wired',   label: "Wired in the evening, can't wind down" },
      { id: 'all-day',         label: 'Tense all day' },
    ],
  },
  {
    id: 'collagenOk',
    triggers: ['skin-hair-nails'],
    serves: ['skin-hair-nails'],
    question: 'Our skin & hair support uses bovine collagen — any restrictions?',
    hint: 'There is a plant-based version, so this is not a dead end',
    options: [
      { id: 'ok',     label: 'No restrictions' },
      { id: 'veggie', label: 'Vegetarian / vegan' },
    ],
  },
]

export function pickWellbeingQuestions(goals: Goal[]): WellbeingQuestion[] {
  const selected: WellbeingQuestion[] = []
  const uncovered = new Set(goals.filter(g => WELLBEING_QUESTIONS.some(q => q.triggers.includes(g))))
  while (uncovered.size > 0 && selected.length < 3) {
    let best: WellbeingQuestion | null = null
    let bestCoverage = 0
    for (const q of WELLBEING_QUESTIONS) {
      if (selected.includes(q)) continue
      if (!q.triggers.some(t => uncovered.has(t))) continue
      const coverage = q.serves.filter(s => uncovered.has(s)).length
      if (coverage > bestCoverage) { bestCoverage = coverage; best = q }
    }
    if (!best) break
    selected.push(best)
    best.serves.forEach(s => uncovered.delete(s))
    best.triggers.forEach(t => uncovered.delete(t))
  }
  return selected
}

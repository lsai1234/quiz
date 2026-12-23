/**
 * The trainer at a glance: a few facts, each a figure and what it's for, from
 * the founders' own lines ("Under 20 min | 5K"). Pure and client-safe.
 */
export interface TrainerFact {
  figure: string
  what: string
}

export function trainerFacts(text: string | null | undefined): TrainerFact[] {
  return (text ?? '')
    .split('\n')
    .map((l) => l.split('|').map((s) => s.trim()))
    .filter((p) => p.length === 2 && p[0] && p[1])
    .slice(0, 4)
    .map(([figure, what]) => ({ figure, what }))
}

/**
 * Jack's first profile was typed as notes, in the first person, and went out
 * word for word. Those notes, and only those, read as the breakdown they were
 * meant for; the founders' form then shows this version, to change as they like.
 */
export function readProfile(bio: string, facts: string): { bio: string; facts: string } {
  if (!/^I run a 5K in under 20 minutes\b/i.test(bio)) return { bio, facts }
  return {
    bio: 'A runner first, with HIIT and strength training alongside. Jack likes sessions that make you work hard and leave you stronger.',
    facts: facts || 'Sub-20 min | 5K\nAbout 1:30 | Half marathon\nSub-4 hr | Marathon',
  }
}

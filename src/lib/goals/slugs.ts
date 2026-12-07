/**
 * Every goal's public slug, as a plain list: `proxy.ts` reads it to know which
 * `/quiz?goal=` links have a goal screen, and loads nothing else to do it.
 * Must match `GOAL_SETUP` in `./setup.ts` (a test holds them together).
 */
export const GOAL_SLUG_LIST = [
  'muscle', 'lean', 'energy', 'performance', 'recovery', 'mass', 'hydration', 'health',
  'sleep', 'stress', 'focus', 'immune', 'skin-hair-nails', 'gut', 'menopause',
] as const

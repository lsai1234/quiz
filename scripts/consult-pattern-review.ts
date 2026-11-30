/**
 * Write Amp's pattern library as a page to review.
 *
 *   npm run review:patterns -- <out.html>
 *
 * Built by src/lib/consult/patterns/review.ts from the library itself, so the
 * page always shows exactly what the engine will use. The scorecard runs the
 * engine against simulated people first (about a minute).
 */
import { writeFileSync } from 'fs'
import { buildPatternReview } from '../src/lib/consult/patterns/review'
import { scorecard } from '../src/lib/consult/patterns/simulate'

const out = process.argv[2]
if (!out) {
  console.error('Usage: npm run review:patterns -- <out.html>')
  process.exit(1)
}
console.log('scoring the engine against simulated people…')
writeFileSync(out, buildPatternReview(scorecard()))
console.log(`wrote ${out}`)

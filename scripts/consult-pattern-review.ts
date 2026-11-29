/**
 * Write Amp's pattern library as a page to review.
 *
 *   npm run review:patterns -- <out.html>
 *
 * Built by src/lib/consult/patterns/review.ts from the library itself, so the
 * page always shows exactly what the engine will use.
 */
import { writeFileSync } from 'fs'
import { buildPatternReview } from '../src/lib/consult/patterns/review'

const out = process.argv[2]
if (!out) {
  console.error('Usage: npm run review:patterns -- <out.html>')
  process.exit(1)
}
writeFileSync(out, buildPatternReview())
console.log(`wrote ${out}`)

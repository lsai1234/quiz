/**
 * A small line drawing for each warm-up move: where the body is, and an arrow
 * for the way it goes. Drawn here so there's a picture before there's a clip.
 */
const BODY = { fill: 'none', stroke: 'var(--ink-1)', strokeWidth: 3, strokeLinecap: 'round', strokeLinejoin: 'round' } as const
const WAY = { fill: 'none', stroke: 'var(--accent)', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' } as const
const Head = ({ x, y }: { x: number; y: number }) => <circle cx={x} cy={y} r={5} fill="var(--ink-1)" />

const DRAWN: Record<string, React.ReactNode> = {
  'arm-circles': (
    <>
      <Head x={36} y={14} />
      <path {...BODY} d="M36 21v20M36 41l-7 19M36 41l7 19M36 26H18M36 26h18" />
      <path {...WAY} d="M11 20a8 8 0 1 0 2 12M13 32l-5 0M13 32l1-5M61 20a8 8 0 1 1-2 12M59 32l5 0M59 32l-1-5" />
    </>
  ),
  'cat-cow': (
    <>
      <Head x={60} y={36} />
      <path {...BODY} d="M53 34Q38 18 20 34M53 34l-1 24M20 34l0 24M20 58h-9" />
      <path {...WAY} d="M37 20V7M33 11l4-4 4 4M37 34v13M33 43l4 4 4-4" />
    </>
  ),
  'thread-the-needle': (
    <>
      <Head x={56} y={48} />
      <path {...BODY} d="M50 44L22 30M22 30v28M22 58h-9M50 44L30 56M50 42l4-26" />
      <path {...WAY} d="M61 18q9 10 5 22M66 40l-5-3M66 40l2-6" />
    </>
  ),
  'worlds-greatest-stretch': (
    <>
      <Head x={48} y={26} />
      <path {...BODY} d="M44 31L26 42M26 42L6 58M26 42l20 0M46 42v16M46 58h6M44 32l-4 26M44 31l-2-24" />
      <path {...WAY} d="M54 42q12-14-3-30M51 12l1 6M51 12l6 1" />
    </>
  ),
  'leg-swings': (
    <>
      <path {...BODY} stroke="var(--ink-3)" d="M12 6v54" />
      <Head x={34} y={13} />
      <path {...BODY} d="M34 20v20M34 40v20M34 40l16 15M34 26L13 28" />
      <path {...WAY} d="M20 58Q36 70 55 56M55 56l-6 0M55 56l-2 6M20 58l6-1M20 58l1 5" />
    </>
  ),
}

export function WarmupArt({ id, size = 72 }: { id: string; size?: number }) {
  const art = DRAWN[id]
  return art ? (
    <svg viewBox="0 0 72 68" width={size} height={(size * 68) / 72} aria-hidden data-warmup-art={id} className="shrink-0">
      {art}
    </svg>
  ) : null
}

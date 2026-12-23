import { useId, type ReactNode } from 'react'
import type { ArtKind } from '@/lib/shop/category-tiles'

/**
 * A category's picture when nobody has uploaded one: matt black packs with no
 * label, lit from behind in cyan, the look of the shop's own artwork. Drawn
 * rather than photographed, so it's a few hundred bytes and sharp at any size.
 * Decoration only: the tile's words name the category.
 */
export function CategoryArt({ kind }: { kind: ArtKind }) {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const body = `url(#${id}b)`
  const lid = `url(#${id}l)`

  const tub = (x: number, y: number, w: number, h: number) => (
    <g key={`t${x}`}>
      <rect x={x} y={y + h * 0.2} width={w} height={h * 0.8} rx={w * 0.1} fill={body} />
      <rect x={x - w * 0.02} y={y} width={w * 1.04} height={h * 0.22} rx={w * 0.05} fill={lid} />
      {Array.from({ length: 11 }, (_, i) => (
        <path key={i} d={`M${x + (w * (i + 0.75)) / 11.5} ${y + h * 0.045}v${h * 0.13}`} className="sf-art-rib" />
      ))}
      <path d={`M${x + w * 0.1} ${y + h * 0.34}v${h * 0.52}`} className="sf-art-shine" />
    </g>
  )
  const capsuleJar = (x: number, y: number, w: number, h: number) => (
    <g key={`c${x}`}>
      <path d={`M${x + w * 0.16} ${y + h * 0.2}h${w * 0.68}q${w * 0.16} ${h * 0.06} ${w * 0.16} ${h * 0.18}v${h * 0.52}q0 ${h * 0.1} ${-w * 0.14} ${h * 0.1}h${-w * 0.72}q${-w * 0.14} 0 ${-w * 0.14} ${-h * 0.1}v${-h * 0.52}q0 ${-h * 0.12} ${w * 0.16} ${-h * 0.18}z`} fill={body} />
      <rect x={x + w * 0.12} y={y} width={w * 0.76} height={h * 0.2} rx={w * 0.06} fill={lid} />
      {Array.from({ length: 8 }, (_, i) => (
        <path key={i} d={`M${x + w * 0.18 + (w * 0.64 * i) / 7} ${y + h * 0.04}v${h * 0.12}`} className="sf-art-rib" />
      ))}
      <path d={`M${x + w * 0.1} ${y + h * 0.42}v${h * 0.44}`} className="sf-art-shine" />
    </g>
  )
  const pouch = (x: number, y: number, w: number, h: number) => (
    <g key={`p${x}`}>
      <path d={`M${x + w * 0.04} ${y}h${w * 0.92}l${w * 0.04} ${h * 0.5}l${-w * 0.03} ${h * 0.46}q${-w * 0.47} ${h * 0.08} ${-w * 0.94} 0l${-w * 0.03} ${-h * 0.46}z`} fill={body} />
      <path d={`M${x + w * 0.04} ${y + h * 0.1}h${w * 0.92}`} className="sf-art-seam" />
      <path d={`M${x + w * 0.05} ${y + h * 0.88}q${w * 0.45} ${-h * 0.1} ${w * 0.9} 0`} className="sf-art-seam" />
      <path d={`M${x + w * 0.09} ${y + h * 0.2}l${-w * 0.02} ${h * 0.34}`} className="sf-art-shine" />
    </g>
  )
  const shaker = (x: number, y: number, w: number, h: number) => (
    <g key={`s${x}`}>
      <path d={`M${x + w * 0.02} ${y + h * 0.28}h${w * 0.96}l${-w * 0.1} ${h * 0.68}q${-w * 0.02} ${h * 0.04} ${-w * 0.08} ${h * 0.04}h${-w * 0.6}q${-w * 0.06} 0 ${-w * 0.08} ${-h * 0.04}z`} fill={body} />
      <rect x={x - w * 0.03} y={y + h * 0.13} width={w * 1.06} height={h * 0.17} rx={w * 0.07} fill={lid} />
      <path d={`M${x + w * 0.12} ${y + h * 0.13}l${w * 0.05} ${-h * 0.12}h${w * 0.24}l${w * 0.05} ${h * 0.12}z`} fill={lid} />
      <path d={`M${x + w * 0.56} ${y + h * 0.13}q${w * 0.18} ${-h * 0.14} ${w * 0.34} 0`} className="sf-art-loop" />
      {[0.5, 0.6, 0.7, 0.8].map((t) => (
        <path key={t} d={`M${x + w * 0.62} ${y + h * t}h${w * 0.14}`} className="sf-art-seam" />
      ))}
      <path d={`M${x + w * 0.11} ${y + h * 0.36}l${w * 0.06} ${h * 0.5}`} className="sf-art-shine" />
    </g>
  )
  const tablets = (x: number, y: number, w: number, h: number) => (
    <g key={`u${x}`}>
      <rect x={x} y={y + h * 0.12} width={w} height={h * 0.88} rx={w * 0.14} fill={body} />
      <rect x={x - w * 0.04} y={y} width={w * 1.08} height={h * 0.16} rx={w * 0.12} fill={lid} />
      <path d={`M${x + w * 0.16} ${y + h * 0.26}v${h * 0.62}`} className="sf-art-shine" />
    </g>
  )

  const scenes: Record<ArtKind, ReactNode> = {
    tub: tub(42, 40, 80, 88),
    duo: [tub(66, 34, 66, 92), tub(26, 78, 50, 52)],
    capsules: [capsuleJar(76, 38, 54, 90), capsuleJar(30, 66, 46, 64)],
    pouch: [pouch(56, 34, 74, 96), capsuleJar(26, 78, 38, 52)],
    shaker: shaker(50, 26, 60, 106),
    tube: [tablets(82, 34, 30, 96), tablets(48, 52, 28, 78)],
    bar: (
      <g transform="rotate(-14 80 90)">
        <path d="M22 66l5-4 5 4 5-4 5 4h76l5-4 5 4 5-4 5 4v42l-5 4-5-4-5 4-5-4H42l-5 4-5-4-5 4-5-4z" fill={body} />
        <path d="M44 66v42M116 66v42" className="sf-art-seam" />
        <path d="M50 73h58" className="sf-art-shine" />
      </g>
    ),
    set: [pouch(84, 34, 50, 94), tablets(62, 40, 24, 90), tub(22, 74, 50, 56)],
    barbell: (
      <g transform="rotate(-12 80 86)">
        <rect x="6" y="82" width="148" height="8" rx="4" fill={lid} />
        <rect x="26" y="44" width="16" height="84" rx="6" fill={body} />
        <rect x="44" y="56" width="12" height="60" rx="5" fill={body} />
        <rect x="118" y="44" width="16" height="84" rx="6" fill={body} />
        <rect x="104" y="56" width="12" height="60" rx="5" fill={body} />
        <path d="M29 54v62M121 54v62" className="sf-art-shine" />
      </g>
    ),
    tag: (
      <g transform="rotate(-18 80 84)">
        <path d="M34 58q0-8 8-8h40q5 0 8 3l36 28q5 4 0 8l-36 28q-3 3-8 3H42q-8 0-8-8z" fill={body} />
        <circle cx="106" cy="85" r="6" className="sf-art-hole" />
        <path d="M58 98l22-26" className="sf-art-mark" />
        <circle cx="59" cy="75" r="5" className="sf-art-mark" />
        <circle cx="79" cy="95" r="5" className="sf-art-mark" />
      </g>
    ),
  }

  return (
    <svg aria-hidden className="sf-art" viewBox="0 0 160 200" preserveAspectRatio="xMidYMin slice" focusable="false">
      <defs>
        <radialGradient id={`${id}h`} cx="68%" cy="22%" r="62%">
          <stop offset="0" className="sf-art-haze-a" />
          <stop offset="0.45" className="sf-art-haze-b" />
          <stop offset="1" className="sf-art-haze-c" />
        </radialGradient>
        <radialGradient id={`${id}f`} cx="50%" cy="50%" r="50%">
          <stop offset="0" className="sf-art-floor-a" />
          <stop offset="1" className="sf-art-haze-c" />
        </radialGradient>
        <linearGradient id={`${id}b`} x1="0" x2="1" y1="0" y2="0.12">
          <stop offset="0" className="sf-art-rim" />
          <stop offset="0.045" className="sf-art-dark" />
          <stop offset="0.3" className="sf-art-mid" />
          <stop offset="0.62" className="sf-art-dark" />
          <stop offset="0.93" className="sf-art-dark" />
          <stop offset="1" className="sf-art-rim-soft" />
        </linearGradient>
        <linearGradient id={`${id}l`} x1="0" x2="1" y1="0" y2="0.3">
          <stop offset="0" className="sf-art-rim" />
          <stop offset="0.06" className="sf-art-mid" />
          <stop offset="0.4" className="sf-art-top" />
          <stop offset="0.75" className="sf-art-dark" />
          <stop offset="1" className="sf-art-rim-soft" />
        </linearGradient>
      </defs>
      <rect width="160" height="200" fill={`url(#${id}h)`} />
      <ellipse cx="80" cy="131" rx="74" ry="11" fill={`url(#${id}f)`} />
      {scenes[kind]}
    </svg>
  )
}

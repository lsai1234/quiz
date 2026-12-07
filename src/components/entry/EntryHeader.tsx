import Link from 'next/link'

const ACCENT = '#00D4FF'

export function CHRGDIcon({ size = 26 }: { size?: number }) {
  return (
    <svg width={size} height={Math.round(size * 1.15)} viewBox="0 0 100 115" fill="none" aria-hidden="true">
      <rect x="36" y="1" width="28" height="13" rx="6" fill="white" />
      <rect x="6" y="12" width="88" height="101" rx="28" fill="none" stroke="white" strokeWidth="7" />
      <rect x="19" y="28" width="62" height="13" rx="4" fill="white" />
      <rect x="19" y="48" width="62" height="13" rx="4" fill="white" />
      <path d="M58 22L32 62H51L40 97L76 52H57L58 22Z" fill={ACCENT} />
    </svg>
  )
}

/**
 * The top of every screen an ad lands on (the chooser, a goal's screen, the
 * Amp Consult): the logo goes home, and the shop is one tap away, so nobody
 * who came for one tub is trapped in a questionnaire.
 */
export function EntryHeader() {
  return (
    <header className="relative z-10 flex items-center justify-between px-5 pt-5 pb-2 max-w-lg mx-auto w-full" data-entry-header>
      <Link
        href="/"
        aria-label="getCHRGD home"
        className="inline-flex items-center gap-2 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00D4FF]/70"
      >
        <CHRGDIcon size={22} />
        <span className="font-black text-base tracking-tight text-white" style={{ fontFamily: 'var(--font-display)' }}>getCHRGD</span>
      </Link>
      <Link
        href="/shop"
        className="text-[13px] font-semibold text-white/80 hover:text-white px-3 py-1.5 rounded-full border border-white/15 hover:border-white/35 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00D4FF]/70"
      >
        Shop
      </Link>
    </header>
  )
}

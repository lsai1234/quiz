import Link from 'next/link'
import { CHRGDLogo } from '@/components/brand/CHRGDLogo'
import { BOX_COPY } from '@/lib/offer/box-copy'

/** The top of the results page: whose site this is, and the way back to their answers. */
export function RevealBar({ onChangeAnswers }: { onChangeAnswers?: () => void }) {
  return (
    <header
      className="flex items-center justify-between gap-3 px-5"
      style={{ background: 'var(--color-bg)', color: 'var(--color-text)', paddingTop: 'max(0.75rem, env(safe-area-inset-top))', paddingBottom: '0.75rem', minHeight: '3.5rem' }}
      data-reveal-bar
    >
      <Link href="/" aria-label="getCHRGD">
        <CHRGDLogo markSize={20} wordClassName="text-base" />
      </Link>
      {onChangeAnswers && (
        <button type="button" onClick={onChangeAnswers} className="min-h-[44px] text-[13px] font-semibold" style={{ color: 'var(--color-text-2)', fontFamily: 'var(--font-display)' }} data-change-answers>
          {BOX_COPY.changeAnswers}
        </button>
      )}
    </header>
  )
}

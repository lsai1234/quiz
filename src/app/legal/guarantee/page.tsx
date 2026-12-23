import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { getOfferSettings } from '@/lib/offer/store'
import { guaranteeTerms } from '@/lib/offer/terms'

/**
 * The first-box guarantee's terms (Option 1), linked from beside every place
 * the guarantee is said. Not found while the guarantee is off: a page promising a
 * refund we don't offer shouldn't be there to read.
 */
export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'First-box guarantee terms — CHRGD',
  robots: { index: false, follow: true },
}

export default async function GuaranteeTermsPage() {
  const { services } = await getOfferSettings()
  if (!services.guarantee) notFound()
  const sections = guaranteeTerms()
  return (
    <main className="min-h-screen px-5 py-10" style={{ background: 'var(--color-bg)' }}>
      <div className="max-w-lg mx-auto">
        <h1 className="text-2xl font-black tracking-tight mb-6" style={{ fontFamily: 'var(--font-display)', color: 'var(--color-text)' }}>
          First-box guarantee terms
        </h1>
        <div className="text-sm leading-relaxed" style={{ color: 'var(--color-text-2)' }}>
          {sections.map((s) => (
            <section key={s.heading} className="mb-6">
              <h2 className="text-sm font-black mb-1" style={{ color: 'var(--color-text)' }}>{s.heading}</h2>
              {s.lines.map((line) => (
                <p key={line} className="mb-2">{line}</p>
              ))}
            </section>
          ))}
        </div>
      </div>
    </main>
  )
}

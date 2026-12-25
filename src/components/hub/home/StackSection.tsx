'use client'

import { useState } from 'react'
import { Badge, Card, Modal, ModalBody, ModalHeader, buttonSurface } from '@/components/system'
import { HUB_COPY as C } from '@/lib/hub/copy'
import type { GuideProductLite, HubHome } from '@/lib/hub/home-types'
import { careTipsFor, faqsFor } from '@/lib/tips/pick'
import { Icon, type IconName } from '@/components/ui/Icon'
import type { SwapGroup } from '@/lib/catalogue/types'
import { body, col, eyebrow, meta, Plate, SectionHead, strong } from './ui'

/** A glyph for a product with no photo, from its type and kind. */
export function glyphFor(type: string, kind: string | null): IconName {
  const of = `${type} ${kind ?? ''}`
  if (/capsule|tablet|softgel|gumm|vitamin|omega|fish oil|magnesium|zinc|mineral|iron|zma|adaptogen|probiotic|joint|sleep|menopause/i.test(of)) return 'capsule'
  if (/powder|drink|shot|liquid|gel|protein|creatine|workout|electrolyte|hydration|bcaa|amino|greens|collagen|fibre/i.test(of)) return 'shaker'
  return 'hexagon'
}

/**
 * Their stack: a line for each product, with its moment on their day, that
 * opens into "more on this product": on your day, what's in a serving,
 * the approved science with its condition of use, the label's warnings,
 * storing and mixing, and common questions.
 */
export function StackSection({ guide }: { guide: NonNullable<HubHome['guide']> }) {
  const [open, setOpen] = useState<GuideProductLite | null>(null)
  const page = buttonSurface('ghost', 'sm')
  return (
    <section data-stack>
      <SectionHead
        title={C.guideTitle}
        action={
          <a href={`/stack-guide/${guide.token}`} className={page.className} style={page.style}>
            {C.guideOpen}
          </a>
        }
      />
      <ul className="hub-list">
        {guide.products.map((p) => (
          <li key={p.id}>
            <a
              href={`#product-${p.id}`}
              onClick={(e) => {
                e.preventDefault()
                setOpen(p)
              }}
              className="hub-row-link system-focus"
              data-stack-product={p.id}
            >
              <Plate imageUrl={p.imageUrl} icon={glyphFor(p.type, p.kind)} />
              <span className="min-w-0" style={{ flex: 1 }}>
                <span style={{ ...strong, display: 'block' }}>{p.short}</span>
                <span style={{ ...meta, display: 'block' }}>{[p.time ?? p.moment, p.amount].filter(Boolean).join(', ')}</span>
              </span>
              {p.daysLeft !== null && <span style={{ ...meta, whiteSpace: 'nowrap' }}>{C.daysLeft(p.daysLeft)}</span>}
              <span aria-hidden className="shrink-0" style={{ color: 'var(--ink-3)' }}>
                <Icon name="chevron-right" size={16} />
              </span>
            </a>
          </li>
        ))}
      </ul>
      {open && <ProductSheet product={open} onClose={() => setOpen(null)} />}
    </section>
  )
}

function ProductSheet({ product: p, onClose }: { product: GuideProductLite; onClose: () => void }) {
  return (
    <Modal onClose={onClose} presentation="sheet" size="md" label={p.title}>
      <ModalHeader eyebrow={p.type} title={p.short} subtitle={[p.time, p.moment, p.daysLabel].filter(Boolean).join(' · ')} />
      <ModalBody>
        <ProductInfo product={p} />
      </ModalBody>
    </Modal>
  )
}

/** Everything about taking one product: its time, a serving, storing it, common questions and the label. */
export function ProductInfo({ product: p }: { product: GuideProductLite }) {
  const care = careTipsFor(p.kind as SwapGroup | null)
  const faqs = faqsFor(p.kind as SwapGroup | null)
  return (
        <div style={col('var(--space-5)')} data-product-sheet={p.id}>
          <section>
            <h3 style={eyebrow}>{C.productOn}</h3>
            <p style={{ ...strong, marginTop: 'var(--space-2)' }}>{[p.time, p.moment].filter(Boolean).join(', ')}</p>
            <p style={body}>{[p.daysLabel, p.amount].filter(Boolean).join(' · ')}</p>
          </section>
          {p.serving && (
            <section>
              <h3 style={eyebrow}>{C.productServing}</h3>
              <p style={{ ...body, marginTop: 'var(--space-2)' }}>{p.serving}</p>
            </section>
          )}
          {p.claims.length > 0 && (
            <section>
              <h3 style={eyebrow}>{C.productScience}</h3>
              <ul style={{ ...col('var(--space-2)'), marginTop: 'var(--space-2)' }}>
                {p.claims.map((c) => (
                  <li key={c.text}>
                    <Card padding="tight" tone="accent">
                      <p style={{ ...body, color: 'var(--ink-1)' }}>“{c.text}”</p>
                      {c.condition && <p style={meta}>{c.condition}</p>}
                    </Card>
                  </li>
                ))}
              </ul>
              <p style={{ ...meta, marginTop: 'var(--space-2)' }}>{C.productScienceNote}</p>
            </section>
          )}
          {care.length > 0 && (
            <section>
              <h3 style={eyebrow}>{C.productCare}</h3>
              <ul style={{ ...col('var(--space-3)'), marginTop: 'var(--space-2)' }}>
                {care.map((t) => (
                  <li key={t.id}>
                    <p style={{ ...strong, fontSize: 'var(--text-body-sm)' }}>{t.title}</p>
                    <p style={body}>{t.text}</p>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <section>
            <h3 style={eyebrow}>{C.productQuestions}</h3>
            <ul style={{ ...col('var(--space-3)'), marginTop: 'var(--space-2)' }}>
              {faqs.map((f) => (
                <li key={f.q}>
                  <p style={{ ...strong, fontSize: 'var(--text-body-sm)' }}>{f.q}</p>
                  <p style={body}>{f.a}</p>
                </li>
              ))}
            </ul>
          </section>
          {p.warnings.length > 0 && (
            <section>
              <h3 style={eyebrow}>{C.productWarnings}</h3>
              <div style={{ ...col('var(--space-1)'), marginTop: 'var(--space-2)' }}>
                {p.warnings.map((w) => (
                  <p key={w} style={meta}>
                    {w}
                  </p>
                ))}
              </div>
            </section>
          )}
          <div>
            <Badge tone="neutral">{p.type}</Badge>
          </div>
        </div>
  )
}

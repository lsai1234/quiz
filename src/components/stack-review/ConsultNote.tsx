'use client'

import { pharmacistNoteFor, type ConsultExclusions } from '@/lib/consult/exclusions'
import { PHARMACIST_NOTE_TITLE, WEIGHT_MEDS_NOTES, hasWeightMedsLines, pharmacistNoteText } from '@/lib/consult/pharmacist-note'

/**
 * What a stack from the Amp Consult brings onto this page (builds H9, H10).
 *
 *   - The pharmacist note, when the circuit check involved a medicine. It
 *     travels with the stack rather than staying behind on the consult. With
 *     weight-loss medication, its two lines (`WEIGHT_MEDS_NOTES`) go with it.
 *
 * Styled in this page's own palette: it is part of the results page, not the
 * consult.
 */
export function ConsultNote({ exclusions }: { exclusions: ConsultExclusions }) {
  return (
    <div className="flex flex-col gap-3">
      {exclusions.pharmacistNote && (
        <div
          role="note"
          className="rounded-2xl border px-4 py-3"
          style={{ borderColor: 'var(--color-border-2)', background: 'var(--color-surface)' }}
        >
          <p className="text-xs font-bold" style={{ color: 'var(--color-text)', fontFamily: 'var(--font-display)' }}>
            {PHARMACIST_NOTE_TITLE}
          </p>
          <p className="text-xs mt-1 leading-relaxed" style={{ color: 'var(--color-muted)' }}>
            {pharmacistNoteText(pharmacistNoteFor(exclusions.excluded))}
          </p>
          {/* Weight-loss medication's own lines, here too: the pattern-led consult goes straight to this page. */}
          {hasWeightMedsLines(pharmacistNoteFor(exclusions.excluded)) &&
            WEIGHT_MEDS_NOTES.map((line) => (
              <p key={line} className="text-xs mt-1 leading-relaxed" style={{ color: 'var(--color-muted)' }} data-weight-meds-note>
                {line}
              </p>
            ))}
        </div>
      )}
    </div>
  )
}

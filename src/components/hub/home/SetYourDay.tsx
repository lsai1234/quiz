'use client'

import { useEffect, useState } from 'react'
import { Button, Modal, ModalBody, ModalFooter, ModalHeader, Note } from '@/components/system'
import { DayFields, dayValue, saveDay, type Day, type DayValue } from './DayFields'
import { DayStrip } from '@/components/hub/welcome/DayStrip'

/**
 * "Set your day": when they get up, go to bed and train, so the guide's times
 * are theirs (`/api/hub/guide-day`). Offered from the Today card; said more
 * plainly when the day is still assumed, because then every time on the card
 * is a guess.
 */
export function SetYourDayButton({ day, onSaved }: { day: Day; onSaved: () => void }) {
  const [open, setOpen] = useState(false)
  // `/myhub?set=day` (a test view, or a link to it) opens it straight away, once.
  useEffect(() => {
    const url = new URL(window.location.href)
    if (url.searchParams.get('set') !== 'day') return
    url.searchParams.delete('set')
    window.history.replaceState(null, '', url.pathname + url.search + url.hash)
    setOpen(true)
  }, [])
  return (
    <>
      <Button variant="ghost" size="sm" icon="clock" onClick={() => setOpen(true)} data-set-day>
        {day.assumed ? 'Not your times? Set your day' : 'Change your day'}
      </Button>
      {open && (
        <SetYourDaySheet
          day={day}
          onClose={() => setOpen(false)}
          onSaved={() => {
            setOpen(false)
            onSaved()
          }}
        />
      )}
    </>
  )
}

function SetYourDaySheet({ day, onClose, onSaved }: { day: Day; onClose: () => void; onSaved: () => void }) {
  const [value, setValue] = useState<DayValue>(() => dayValue(day))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function save() {
    setSaving(true)
    setError(null)
    const problem = await saveDay(value)
    if (!problem) return onSaved()
    setError(problem)
    setSaving(false)
  }

  return (
    <Modal onClose={onClose} presentation="sheet">
      <ModalHeader eyebrow="Your guide" title="Your day" subtitle="Your guide times each product around it. Change it whenever your week changes." />
      <ModalBody>
        <div style={{ display: 'grid', gap: 'var(--space-4)' }} data-day-sheet>
          <DayStrip value={value} />
          <DayFields value={value} onChange={setValue} />
          {error && (
            <Note tone="critical" live="assertive">
              {error}
            </Note>
          )}
        </div>
      </ModalBody>
      <ModalFooter>
        <Button variant="ghost" onClick={onClose}>
          Cancel
        </Button>
        <Button variant="primary" loading={saving} onClick={save}>
          Save my day
        </Button>
      </ModalFooter>
    </Modal>
  )
}

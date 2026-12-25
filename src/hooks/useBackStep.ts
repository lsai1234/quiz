'use client'

import { useEffect, useRef } from 'react'

/**
 * The phone's back button steps back or closes, instead of leaving the page.
 *
 * While `on`, there's one extra entry in the browser's history for this screen
 * (an open sheet, workout mode, a step of the setup). Back takes the entry off
 * and calls `onBack`. Closed any other way, the entry is taken off quietly.
 *
 * The page's address never changes, so the router has nothing to do: these
 * steps are caught before it sees them.
 */
interface Entry {
  back: () => void
}

const MARK = 'chrgdBack'
const stack: Entry[] = []
/** Entries in the browser's history that no screen is using any more. */
let spare = 0
let settling: ReturnType<typeof setTimeout> | null = null
/** Steps back we asked for ourselves. */
let quiet = 0
let listening = false

function onPop(e: PopStateEvent) {
  if (quiet > 0) {
    quiet -= 1
    e.stopImmediatePropagation()
    return
  }
  const top = stack.pop()
  if (!top) return
  e.stopImmediatePropagation()
  top.back()
}

function open(entry: Entry) {
  if (!listening) {
    listening = true
    // On the way down, so it runs before the router's own.
    window.addEventListener('popstate', onPop, { capture: true })
  }
  stack.push(entry)
  // One screen closing as another opens (or an effect run twice) keeps the same entry.
  if (spare > 0) spare -= 1
  else window.history.pushState({ ...(window.history.state ?? {}), [MARK]: true }, '')
}

function close(entry: Entry) {
  const i = stack.indexOf(entry)
  if (i < 0) return
  stack.splice(i, 1)
  spare += 1
  if (settling) return
  settling = setTimeout(() => {
    settling = null
    const n = spare
    spare = 0
    // Gone to another page in the meantime: that entry is behind us, so leave it.
    if (n === 0 || !(window.history.state as Record<string, unknown> | null)?.[MARK]) return
    quiet += 1
    window.history.go(-n)
  }, 0)
}

export function useBackStep(on: boolean, onBack: () => void): void {
  const latest = useRef(onBack)
  useEffect(() => {
    latest.current = onBack
  })
  useEffect(() => {
    if (!on) return
    const entry: Entry = { back: () => latest.current() }
    open(entry)
    return () => close(entry)
  }, [on])
}

/** One step back, for a flow: draw one for each step they've taken. */
export function BackStep({ onBack }: { onBack: () => void }): null {
  useBackStep(true, onBack)
  return null
}

'use client'

import { useRef, useState, type PointerEvent, type RefObject } from 'react'

/** Close enough to an edge that the list scrolls under a row being dragged. */
const EDGE = 72

function scrollerOf(el: HTMLElement): HTMLElement {
  for (let p = el.parentElement; p; p = p.parentElement) {
    const flow = getComputedStyle(p).overflowY
    if ((flow === 'auto' || flow === 'scroll') && p.scrollHeight > p.clientHeight) return p
  }
  return document.scrollingElement as HTMLElement
}

/**
 * Drag a row by its handle (`Grip`) onto one of `places`: a day of the week, or
 * another line of the list. The row follows the finger; letting go anywhere
 * else puts it back. Nothing changes until it lands.
 */
export function useDragTo({ list, places, onDrop }: { list: RefObject<HTMLElement | null>; /** What a row can land on, inside the list. */ places: string; onDrop: (id: string, place: number) => void }) {
  const [drag, setDrag] = useState<{ id: string; dy: number; over: number } | null>(null)
  const from = useRef<{ id: string; y: number; scroller: HTMLElement; top: number } | null>(null)

  const over = (y: number) =>
    [...(list.current?.querySelectorAll<HTMLElement>(places) ?? [])].findIndex((el) => {
      const r = el.getBoundingClientRect()
      return y >= r.top && y < r.bottom
    })
  const stop = () => {
    from.current = null
    setDrag(null)
  }

  const grip = (id: string) => ({
    onPointerDown: (e: PointerEvent<HTMLButtonElement>) => {
      if (e.button !== 0) return
      e.currentTarget.setPointerCapture?.(e.pointerId)
      const scroller = scrollerOf(e.currentTarget)
      from.current = { id, y: e.clientY, scroller, top: scroller.scrollTop }
    },
    onPointerMove: (e: PointerEvent<HTMLButtonElement>) => {
      const at = from.current
      if (!at) return
      if (e.clientY < EDGE) at.scroller.scrollTop -= 8
      else if (e.clientY > window.innerHeight - EDGE) at.scroller.scrollTop += 8
      setDrag({ id: at.id, dy: e.clientY - at.y + (at.scroller.scrollTop - at.top), over: over(e.clientY) })
    },
    onPointerUp: (e: PointerEvent<HTMLButtonElement>) => {
      const at = from.current
      const moved = drag !== null && Math.abs(drag.dy) > 4
      const place = over(e.clientY)
      stop()
      if (at && moved && place >= 0) onDrop(at.id, place)
    },
    onPointerCancel: stop,
  })

  return {
    /** Where a row being dragged would land, or -1. */
    over: drag?.over ?? -1,
    grip,
    /** On the row that moves. */
    row: (id: string) => (drag?.id === id ? { 'data-dragging': '', style: { transform: `translateY(${drag.dy}px)` } } : {}),
  }
}

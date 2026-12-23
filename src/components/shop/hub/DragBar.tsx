'use client'

import { useRef, type PointerEvent } from 'react'

const clamp = (n: number) => Math.min(1, Math.max(0, n))

/**
 * Dragging sideways over an element, as 0 to 1 across it. A touch that turns
 * out to be a scroll changes nothing: the value moves once the finger goes
 * sideways, or on a tap. Give the element `touch-action: pan-y`.
 *
 * `inset` is the dead space at each end, in pixels, from the element's width.
 */
export function useDragX(onAt: (at: number) => void, inset: (width: number) => number) {
  const from = useRef<{ id: number; x: number; y: number; on: boolean } | null>(null)
  const move = (e: PointerEvent<HTMLElement>) => {
    const box = e.currentTarget.getBoundingClientRect()
    const pad = inset(box.width)
    onAt(clamp((e.clientX - box.left - pad) / (box.width - pad * 2)))
  }
  return {
    onPointerDown: (e: PointerEvent<HTMLElement>) => {
      if (e.button !== 0 || !e.isPrimary) return
      from.current = { id: e.pointerId, x: e.clientX, y: e.clientY, on: false }
      e.currentTarget.setPointerCapture?.(e.pointerId)
    },
    onPointerMove: (e: PointerEvent<HTMLElement>) => {
      const f = from.current
      if (!f || f.id !== e.pointerId) return
      if (!f.on && Math.abs(e.clientX - f.x) > 3) f.on = true
      if (f.on) move(e)
    },
    onPointerUp: (e: PointerEvent<HTMLElement>) => {
      const f = from.current
      if (!f || f.id !== e.pointerId) return
      from.current = null
      if (f.on || Math.abs(e.clientY - f.y) < 8) move(e)
    },
    onPointerCancel: () => {
      from.current = null
    },
  }
}

/** The knob's width: it stays inside the track at both ends. */
const KNOB = 34

/**
 * A slider drawn from plain elements. Safari on a phone stretched the native
 * one's thumb over the whole track, so there was nothing to take hold of. The
 * native input is still there, unseen, for a keyboard and a screen reader.
 */
export function DragBar({ label, valueText, min, max, step, value, onChange }: { label: string; valueText: string; min: number; max: number; step: number; value: number; onChange: (v: number) => void }) {
  const drag = useDragX((at) => onChange(min + Math.round((at * (max - min)) / step) * step), () => KNOB / 2)
  const at = (value - min) / (max - min)
  return (
    <div className="sf-hp-drag" {...drag}>
      <input type="range" aria-label={label} aria-valuetext={valueText} min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
      <span aria-hidden className="sf-hp-drag-track">
        <i style={{ width: `calc(${KNOB / 2}px + (100% - ${KNOB}px) * ${at.toFixed(4)})` }} />
      </span>
      <span aria-hidden className="sf-hp-drag-knob" style={{ left: `calc((100% - ${KNOB}px) * ${at.toFixed(4)})` }}>
        <svg viewBox="0 0 20 20" focusable="false"><path d="M7.5 6 3.5 10l4 4M12.5 6l4 4-4 4" /></svg>
      </span>
    </div>
  )
}

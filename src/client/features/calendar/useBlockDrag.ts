import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type RefObject } from 'react'
import { clampStart, offsetToMinutes } from './layout'

export const LONG_PRESS_MS = 300
const MOUSE_THRESHOLD_PX = 5
const TOUCH_CANCEL_PX = 10
const EDGE_PX = 36

export interface DragTarget {
  id: number
  dayIndex: number
  startMin: number
}

export interface DragSource {
  id: number
  dayIndex: number
  startMin: number
}

interface Pending extends DragSource {
  pointerId: number
  pointerType: string
  x: number
  y: number
  grabMin: number
  active: boolean
  timer: number | null
}

/**
 * Przeciąganie bloków (pointer events: mysz, dotyk, rysik). Mysz: start po przesunięciu o 5 px.
 * Dotyk: przytrzymanie 300 ms — ruch wcześniej oznacza przewijanie, więc go nie blokujemy; po aktywacji
 * blokujemy przewijanie (`touchmove` z preventDefault). Escape anuluje. Krok 15 min.
 */
export function useBlockDrag({
  bodyRef,
  scrollRef,
  dayCount,
  onDrop,
}: {
  bodyRef: RefObject<HTMLElement | null>
  scrollRef: RefObject<HTMLElement | null>
  dayCount: number
  onDrop: (source: DragSource, target: DragTarget) => void
}) {
  const [drag, setDrag] = useState<DragTarget | null>(null)
  const pending = useRef<Pending | null>(null)
  const suppressClick = useRef(false)
  const cleanupRef = useRef<() => void>(() => undefined)
  const onDropRef = useRef(onDrop)
  const dayCountRef = useRef(dayCount)
  useEffect(() => {
    onDropRef.current = onDrop
    dayCountRef.current = dayCount
  })
  useEffect(() => () => cleanupRef.current(), [])

  const pointerTarget = useCallback(
    (p: Pending, clientX: number, clientY: number): DragTarget | null => {
      const body = bodyRef.current
      if (!body) return null
      const rect = body.getBoundingClientRect()
      const count = dayCountRef.current
      const dayIndex = Math.max(0, Math.min(count - 1, Math.floor(((clientX - rect.left) / rect.width) * count)))
      return { id: p.id, dayIndex, startMin: clampStart(offsetToMinutes(clientY - rect.top) - p.grabMin) }
    },
    [bodyRef],
  )

  const onBlockPointerDown = useCallback(
    (event: ReactPointerEvent, source: DragSource) => {
      if (event.pointerType === 'mouse' && event.button !== 0) return
      cleanupRef.current()
      const body = bodyRef.current
      if (!body) return
      const rect = body.getBoundingClientRect()
      const p: Pending = {
        ...source,
        pointerId: event.pointerId,
        pointerType: event.pointerType,
        x: event.clientX,
        y: event.clientY,
        grabMin: offsetToMinutes(event.clientY - rect.top) - source.startMin,
        active: false,
        timer: null,
      }
      pending.current = p
      const touchLike = event.pointerType !== 'mouse'

      const activate = () => {
        p.active = true
        setDrag({ id: p.id, dayIndex: p.dayIndex, startMin: p.startMin })
      }
      const move = (e: PointerEvent) => {
        if (e.pointerId !== p.pointerId) return
        const dist = Math.hypot(e.clientX - p.x, e.clientY - p.y)
        if (!p.active) {
          if (touchLike) {
            if (dist > TOUCH_CANCEL_PX) cleanupRef.current() // użytkownik przewija
            return
          }
          if (dist < MOUSE_THRESHOLD_PX) return
          activate()
        }
        const target = pointerTarget(p, e.clientX, e.clientY)
        if (target) setDrag(target)
        const scroller = scrollRef.current
        if (scroller) {
          const box = scroller.getBoundingClientRect()
          if (e.clientY < box.top + EDGE_PX + 44) scroller.scrollTop -= 10
          else if (e.clientY > box.bottom - EDGE_PX) scroller.scrollTop += 10
        }
      }
      const finish = (commit: boolean, e?: PointerEvent) => {
        const wasActive = p.active
        const target = commit && wasActive && e ? pointerTarget(p, e.clientX, e.clientY) : null
        cleanupRef.current()
        if (wasActive) {
          suppressClick.current = true
          window.setTimeout(() => (suppressClick.current = false), 60)
        }
        if (target && (target.dayIndex !== source.dayIndex || target.startMin !== source.startMin)) onDropRef.current(source, target)
      }
      const up = (e: PointerEvent) => {
        if (e.pointerId === p.pointerId) finish(true, e)
      }
      const cancel = (e: PointerEvent) => {
        if (e.pointerId === p.pointerId) finish(false)
      }
      const key = (e: KeyboardEvent) => {
        if (e.key === 'Escape') finish(false)
      }
      const blockScroll = (e: TouchEvent) => {
        if (p.active && e.cancelable) e.preventDefault()
      }

      window.addEventListener('pointermove', move)
      window.addEventListener('pointerup', up)
      window.addEventListener('pointercancel', cancel)
      window.addEventListener('keydown', key)
      window.addEventListener('touchmove', blockScroll, { passive: false })
      if (touchLike) p.timer = window.setTimeout(activate, LONG_PRESS_MS)

      cleanupRef.current = () => {
        if (p.timer !== null) window.clearTimeout(p.timer)
        window.removeEventListener('pointermove', move)
        window.removeEventListener('pointerup', up)
        window.removeEventListener('pointercancel', cancel)
        window.removeEventListener('keydown', key)
        window.removeEventListener('touchmove', blockScroll)
        pending.current = null
        cleanupRef.current = () => undefined
        setDrag(null)
      }
    },
    [bodyRef, scrollRef, pointerTarget],
  )

  /** Po przeciągnięciu przeglądarka wysyła `click` — ignorujemy go, żeby nie otwierać arkusza. */
  const shouldIgnoreClick = useCallback(() => suppressClick.current, [])

  return { drag, onBlockPointerDown, shouldIgnoreClick }
}

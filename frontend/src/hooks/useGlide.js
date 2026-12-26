import { useLayoutEffect, useRef, useState } from 'react'
import { glideStep, hold } from '../utils/glide'

/**
 * Positions to draw now, on their way to `target`, the chart of the moment `instant`. A new
 * `motion` ({ ms }) makes them glide; without one, or when only the target changes, they are there
 * at once. `wheel` is a ref that gets the moment the drawing has reached and `halt`, which stops it there.
 * `held` ({ [key]: longitude }), if any, is under the person's finger and does not glide; when let go, it starts from there.
 */
export function useGlide(target, instant, motion, wheel, held) {
  const [positions, setPositions] = useState(target)
  const current = useRef({ positions: target, instant })
  const usedMotion = useRef(motion)
  const lastHeld = useRef(held)
  if (held) lastHeld.current = held

  useLayoutEffect(() => {
    const from = { ...current.current, positions: hold(current.current.positions, lastHeld.current) }
    if (!held) lastHeld.current = null
    const fresh = motion !== usedMotion.current
    usedMotion.current = motion
    let frame = 0
    const show = (positions, instant) => {
      current.current = { positions, instant }
      wheel.current = { instant, halt: () => cancelAnimationFrame(frame) }
      setPositions(positions)
    }
    if (!fresh || !motion || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      show(target, instant)
      return
    }
    const start = performance.now()
    show(from.positions, from.instant)
    frame = requestAnimationFrame(function draw(now) {
      const part = Math.max(0, (now - start) / motion.ms)
      if (part < 1) {
        show(glideStep(from.positions, target, part), from.instant + (instant - from.instant) * part)
        frame = requestAnimationFrame(draw)
      } else show(target, instant)
    })
    return () => cancelAnimationFrame(frame)
  }, [target, motion])

  return held ? hold(positions, held) : positions
}

import { useLayoutEffect, useRef, useState } from 'react'
import { glideStep } from '../utils/glide'

/**
 * Positions to draw now, on their way to `target`. A new `motion` ({ days, ms }) makes them
 * glide; without one, or when only the target changes, they are there at once.
 */
export function useGlide(target, motion) {
  const [positions, setPositions] = useState(target)
  const current = useRef(target)
  const usedMotion = useRef(motion)

  useLayoutEffect(() => {
    const from = current.current
    const fresh = motion !== usedMotion.current
    usedMotion.current = motion
    const show = next => {
      current.current = next
      setPositions(next)
    }
    if (!fresh || !motion || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      show(target)
      return
    }
    const start = performance.now()
    let frame = requestAnimationFrame(function draw(now) {
      const part = Math.max(0, (now - start) / motion.ms)
      show(part < 1 ? glideStep(from, target, motion.days, part) : target)
      if (part < 1) frame = requestAnimationFrame(draw)
    })
    return () => cancelAnimationFrame(frame)
  }, [target, motion])

  return positions
}

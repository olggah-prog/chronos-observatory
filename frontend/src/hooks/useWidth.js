import { useLayoutEffect, useRef, useState } from 'react'

/** The width of an element in whole pixels, 0 until it is known: [ref, width]. */
export function useWidth() {
  const ref = useRef(null)
  const [width, setWidth] = useState(0)
  useLayoutEffect(() => {
    const measure = () => setWidth(ref.current.clientWidth)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(ref.current)
    return () => observer.disconnect()
  }, [])
  return [ref, width]
}

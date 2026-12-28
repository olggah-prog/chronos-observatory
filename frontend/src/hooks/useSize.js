import { useLayoutEffect, useRef, useState } from 'react'

/** The size of an element in whole pixels, 0 until it is known: [ref, width, height]. What is drawn to fill it must not change it. */
export function useSize() {
  const ref = useRef(null)
  const [[width, height], setSize] = useState([0, 0])
  useLayoutEffect(() => {
    const measure = () => {
      const { clientWidth, clientHeight } = ref.current
      setSize(old => old[0] === clientWidth && old[1] === clientHeight ? old : [clientWidth, clientHeight])
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(ref.current)
    return () => observer.disconnect()
  }, [])
  return [ref, width, height]
}

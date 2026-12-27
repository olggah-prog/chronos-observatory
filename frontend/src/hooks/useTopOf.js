import { useLayoutEffect, useState } from 'react'

/** How far, in pixels, the element of `ref` begins from the top of the page; 0 until it is known. Its own height must not change that. */
export function useTopOf(ref) {
  const [top, setTop] = useState(0)
  useLayoutEffect(() => {
    const measure = () => setTop(Math.round(ref.current.getBoundingClientRect().top + window.scrollY))
    measure()
    // Whatever changes its height above the element changes that of the page too, for example a font that has just come.
    const observer = new ResizeObserver(measure)
    observer.observe(document.body)
    return () => observer.disconnect()
  }, [ref])
  return top
}

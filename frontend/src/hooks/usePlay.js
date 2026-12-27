import { useEffect, useRef, useState } from 'react'

/**
 * A moment that a person moves or lets run, as a part of the whole from 0 to 1. Until then it is `initial`.
 * The whole takes `time` ms. With `fromStart` the first play begins at the very beginning.
 */
export function usePlay(initial, time, fromStart = false) {
  const [part, setPart] = useState(null)
  const [playing, setPlaying] = useState(false)
  const shown = part ?? initial
  const latest = useRef(shown)
  latest.current = shown

  useEffect(() => {
    if (!playing) return
    let frame
    let before = performance.now()
    const step = now => {
      const next = Math.min(1, latest.current + (now - before) / time)
      before = now
      setPart(next)
      if (next < 1) frame = requestAnimationFrame(step)
      else setPlaying(false)
    }
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [playing])

  return {
    part: shown, playing, moved: part !== null,
    move: next => { setPlaying(false); setPart(next) },
    toggle: () => {
      if (!playing && (latest.current >= 1 || (fromStart && part === null))) setPart(0)
      setPlaying(!playing)
    },
  }
}

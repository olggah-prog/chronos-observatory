import { useEffect, useRef, useState } from 'react'

const RUN = 9000 // ms
const STAY = 500 // at the end
const FADE = 350
const PAUSE = 900 // at the moment of the chart again
const FRAME = 30 // ms between two pictures at least; more of them would only warm the computer

const wait = ms => new Promise(resolve => setTimeout(resolve, ms))

/**
 * A small picture comes to life while it is `active`: `part` goes from 0 to 1, then the picture fades and is back at 0.
 * `onDone` is called after each run, and unless it ends `active` the next one begins.
 */
export function useRun(active, onDone) {
  const [part, setPart] = useState(0)
  const [isFaded, setFaded] = useState(false)
  const done = useRef(null)
  done.current = onDone

  useEffect(() => {
    if (!active) return
    let request
    let isOver = false
    let isAway = false // from the moment of the chart
    async function goBack() {
      setFaded(true)
      await wait(FADE)
      setPart(0)
      setFaded(false)
    }
    const run = () => new Promise(resolve => {
      const start = performance.now()
      let last = 0
      const tick = time => {
        const passed = Math.min(1, Math.max(0, time - start) / RUN)
        if (passed === 1 || time - last >= FRAME) {
          last = time
          isAway = true
          setPart(passed)
        }
        if (passed === 1) resolve()
        else request = requestAnimationFrame(tick)
      }
      request = requestAnimationFrame(tick)
    })
    async function live() {
      while (!isOver) {
        await run()
        await wait(STAY)
        if (isOver) return
        isAway = false
        await goBack()
        await wait(PAUSE)
        if (!isOver) done.current?.()
      }
    }
    live()
    return () => {
      isOver = true
      cancelAnimationFrame(request)
      if (isAway) goBack()
    }
  }, [active])

  return { part, isFaded }
}

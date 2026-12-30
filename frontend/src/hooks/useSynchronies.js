import { useEffect, useRef, useState } from 'react'
import { dayAround } from '../utils/synchronies'

const REST = 300 // ms: the list is asked for when the chart has come to rest, or time goes by slowly
const KEPT = 40

/**
 * What fell together on the local day: { state, answer, retry }. `state` is 'loading', 'failed' or 'ready'; while the next day is on its way, `answer` is still that of the one before.
 * `load({ day, start, end, zodiac, place })` gets it. Nothing is asked for unless it is `wanted`.
 */
export function useSynchronies({ wanted, local, clock, place, zodiac, load }) {
  const kept = useRef(new Map())
  const latest = useRef(null)
  const [, changed] = useState(0)
  const [failed, setFailed] = useState(null)
  const [again, setAgain] = useState(0)
  const day = wanted ? dayAround(local, clock) : null
  const key = day && `${day.day} ${day.start} ${zodiac} ${place?.latitude} ${place?.longitude}`

  useEffect(() => {
    if (!key || kept.current.has(key)) return
    let left = false
    const timer = setTimeout(async () => {
      try {
        const answer = await load({ ...day, zodiac, place })
        kept.current.set(key, { ...answer, today: day.midnight })
        if (kept.current.size > KEPT) kept.current.delete(kept.current.keys().next().value)
        if (!left) changed(count => count + 1)
      } catch {
        if (!left) setFailed(key)
      }
    }, REST)
    return () => {
      left = true
      clearTimeout(timer)
    }
  }, [key, again])

  function retry() {
    setFailed(null)
    setAgain(count => count + 1)
  }

  const answer = key ? kept.current.get(key) : null
  if (answer) latest.current = answer
  return { state: answer ? 'ready' : failed === key ? 'failed' : 'loading', answer: answer || latest.current, retry }
}

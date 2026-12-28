import { useEffect, useRef, useState } from 'react'
import { weatherDay } from '../utils/weather'

const REST = 500 // ms: the weather is asked for only when the chart has come to rest
const KEPT = 60

/**
 * The weather of the local day at a place: { state, answer }. `state` is 'none' where there can be no records, 'loading', 'failed', or 'ready' with the answer of the server.
 * `load({ day, start, end, lat, lon })` gets it, `local` is the time on the clock of the place, and without a `place` nothing is asked.
 */
export function useWeather({ place, local, clock, load }) {
  const kept = useRef(new Map())
  const [, changed] = useState(0)
  const [failed, setFailed] = useState(null)
  const [again, setAgain] = useState(0)
  const day = place && weatherDay(local, clock)
  const key = day && `${day.day} ${day.start} ${place.latitude} ${place.longitude}`

  useEffect(() => {
    if (!key || kept.current.has(key)) return
    let left = false
    const timer = setTimeout(async () => {
      try {
        const answer = await load({ day: day.day, start: day.start / 1000, end: day.end / 1000, lat: place.latitude, lon: place.longitude })
        kept.current.set(key, answer)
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
    kept.current.delete(key)
    setFailed(null)
    setAgain(count => count + 1)
  }

  const answer = key ? kept.current.get(key) : null
  return { state: !key ? 'none' : answer ? 'ready' : failed === key ? 'failed' : 'loading', answer, retry }
}

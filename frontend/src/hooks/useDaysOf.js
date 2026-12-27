import { useEffect, useRef, useState } from 'react'
import { instantOf, localTime } from '../utils/time'

const HOUR = 3600000
const DAY = 24 * HOUR
const KEPT = 40 // days that stay loaded
const AT_ONCE = 2 // requests, while the timeline runs

// The days around the chart. Those that the chart has already left are not asked for.
export function useDaysOf(load, instant, clock) {
  const days = useRef(new Map())
  const asked = useRef(new Set())
  const wanted = useRef(null)
  const [failed, setFailed] = useState(false)
  const [, setLoaded] = useState(0)
  const start = instantOf(Math.floor(localTime(instant, clock) / DAY) * DAY, clock)
  wanted.current = start

  function ask() {
    const from = wanted.current
    if (days.current.has(from) || asked.current.has(from) || asked.current.size >= AT_ONCE) return
    asked.current.add(from)
    load(from).then(day => {
      days.current.set(from, { ...day, start: from })
      if (days.current.size > KEPT) days.current.delete(days.current.keys().next().value)
      setFailed(false)
      setLoaded(count => count + 1)
      return true
    }, () => {
      if (wanted.current === from) setFailed(true)
      return wanted.current !== from
    }).then(goOn => {
      asked.current.delete(from)
      if (goOn) ask()
    })
  }
  useEffect(() => {
    setFailed(false)
    ask()
  }, [start])

  const dayOf = at => days.current.get(start)?.start <= at && at < start + 25 * HOUR ? days.current.get(start) : [...days.current.values()].find(day => day.start <= at && at < day.start + 25 * HOUR)
  return { dayOf, failed }
}

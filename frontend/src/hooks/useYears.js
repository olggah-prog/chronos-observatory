import { useRef, useState } from 'react'
import { yearSpan } from '../utils/time'

/** The years around the chart, each loaded once by `load(start)`, see chinese_sky.py. `prepare(year)` can add to what is kept. */
export function useYears(load, clock, prepare) {
  const years = useRef(new Map())
  const [, setLoaded] = useState(0)
  const [failed, setFailed] = useState(false)
  return {
    failed,
    of: number => years.current.get(number) || null,
    want: number => {
      if (years.current.has(number)) return
      years.current.set(number, null)
      setFailed(false)
      const { start } = yearSpan(number, clock)
      load(start).then(year => {
        years.current.set(number, { ...year, start, ...prepare?.(year) })
        setLoaded(count => count + 1)
      }).catch(() => {
        years.current.delete(number)
        setFailed(true)
      })
    },
  }
}

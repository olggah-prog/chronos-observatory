import { useEffect, useRef, useState } from 'react'
import { dateOf } from '../utils/calendar'
import { inRange, localTime } from '../utils/time'
import { cycleStart } from '../utils/yearAnimals'
import { useYears } from './useYears'

/** The answers of the server are kept, so that an instrument opens at once with the year that its small picture has. */
function useKept(load) {
  const kept = useRef(new Map())
  return key => {
    if (!kept.current.has(key)) {
      const answer = load(key)
      kept.current.set(key, answer)
      answer.catch(() => kept.current.delete(key))
    }
    return kept.current.get(key)
  }
}

/** The sixty Chinese years, each loaded once; `of(first)` gives them or null. */
function useCycles(load) {
  const cycles = useRef(new Map())
  const [, setLoaded] = useState(0)
  const [failed, setFailed] = useState(false)
  return {
    failed,
    of: first => cycles.current.get(first) || null,
    want: first => {
      if (cycles.current.has(first)) return
      cycles.current.set(first, null)
      setFailed(false)
      load(first).then(cycle => {
        cycles.current.set(first, cycle)
        setLoaded(count => count + 1)
      }).catch(() => {
        cycles.current.delete(first)
        setFailed(true)
      })
    },
  }
}

/**
 * What the small pictures of the ancient instruments need from the server for the `chart` of the hall: `yearOf(number)` and `cycleOf(first)`, see HallPicture.
 * `loadYear` and `loadCycle` are given back so that they keep their answers, and `ask` tries again.
 */
export function useSkies(chart, loadYear, loadCycle) {
  const [yearFrom, cycleFrom] = [useKept(loadYear), useKept(loadCycle)]
  const years = useYears(yearFrom, chart?.clock)
  const cycles = useCycles(cycleFrom)
  const number = chart && dateOf(localTime(chart.instant, chart.clock)).year

  function ask() {
    if (!chart) return
    // What the pictures come to: the year after, and twelve Chinese years on.
    years.want(number)
    if (inRange(chart.instant + 366 * 86400000)) years.want(number + 1)
    for (const first of new Set([number - 1, number, number + 13].map(cycleStart))) cycles.want(first)
  }
  useEffect(ask, [number])

  return { failed: years.failed || cycles.failed, ask, yearOf: years.of, cycleOf: cycles.of, loadYear: yearFrom, loadCycle: cycleFrom }
}

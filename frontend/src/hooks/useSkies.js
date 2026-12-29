import { useEffect, useRef, useState } from 'react'
import { dateOf } from '../utils/calendar'
import { inRange, localTime } from '../utils/time'
import { cycleStart } from '../utils/yearAnimals'
import { placeKey } from '../utils/pleiadesYear'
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

/** What the server answers, asked once for each key by `want(key)`; `of(key)` gives it or null. */
export function useAnswers(load) {
  const answers = useRef(new Map())
  const [, setLoaded] = useState(0)
  const [failed, setFailed] = useState(false)
  return {
    failed,
    of: key => answers.current.get(key) || null,
    want: key => {
      if (answers.current.has(key)) return
      answers.current.set(key, null)
      setFailed(false)
      load(key).then(answer => {
        answers.current.set(key, answer)
        setLoaded(count => count + 1)
      }).catch(() => {
        answers.current.delete(key)
        setFailed(true)
      })
    },
  }
}

/**
 * What the small pictures of the ancient instruments need from the server for the `chart` of the hall: `yearOf(number)`, `cycleOf(first)` and `pleiades`, see HallPicture.
 * The three functions that load are given back so that they keep their answers, and `ask` tries again.
 */
export function useSkies(chart, loadYear, loadCycle, loadPleiades) {
  const [yearFrom, cycleFrom, pleiadesFrom] = [useKept(loadYear), useKept(loadCycle), useKept(loadPleiades)]
  const years = useYears(yearFrom, chart?.clock)
  const cycles = useAnswers(cycleFrom)
  const pleiades = useAnswers(pleiadesFrom)
  const place = chart?.place && placeKey(chart.place)
  const number = chart && dateOf(localTime(chart.instant, chart.clock)).year

  function ask() {
    if (!chart) return
    // What the pictures come to: the year after, and twelve Chinese years on.
    years.want(number)
    if (inRange(chart.instant + 366 * 86400000)) years.want(number + 1)
    for (const first of new Set([number - 1, number, number + 13].map(cycleStart))) cycles.want(first)
    if (place) pleiades.want(place)
  }
  useEffect(ask, [number, place])

  return { failed: years.failed || cycles.failed || pleiades.failed, ask, yearOf: years.of, cycleOf: cycles.of, pleiades: place ? pleiades.of(place) : null, loadYear: yearFrom, loadCycle: cycleFrom, loadPleiades: pleiadesFrom }
}

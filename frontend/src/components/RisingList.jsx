import { useEffect, useRef, useState } from 'react'
import { clockOf, dateOf, dayName } from '../utils/calendar'
import { localTime, yearSpan } from '../utils/time'
import Choice from './Choice'
import SkyMark from './SkyMark'
import YearChoice from './YearChoice'

const SORTS = [
  { value: 'heliacal', label: 'Heliacal', what: 'The first morning and the last evening when it can be seen near the Sun',
    kinds: { heliacal_rising: 'rising', heliacal_setting: 'setting', evening_first: 'first evening', morning_last: 'last morning' } },
  { value: 'acronychal', label: 'Acronychal', what: 'It rises as the Sun sets, or sets as the Sun rises',
    kinds: { acronychal_rising: 'rising', acronychal_setting: 'setting' } },
]

const LEFT_OUT = {
  all: 'Not calculated this near to the pole, where the nights are light for a large part of the year.',
  Mercury: 'Mercury is left out this far from the equator.',
}

/**
 * Heliacal and acronychal risings and settings of a year at the place of the chart. It opens at the year of
 * `instant`, by the clock of `place`, with the nearest one in the middle. `load(from, to, signal)` gets
 * { risings, heliacal_left_out }; `onPick(rising)` is called with the chosen one, and `said` in it is the word for what happens. `stars` are those of the chart.
 */
export default function RisingList({ instant, place, stars, brightness, disabled, load, onPick }) {
  const [year, setYear] = useState(() => dateOf(localTime(instant, place)).year)
  const [sort, setSort] = useState('heliacal')
  const [found, setFound] = useState({ year: null, risings: [], failed: false })
  const root = useRef(null)
  const list = useRef(null)
  const latestLoad = useRef(load)
  latestLoad.current = load

  useEffect(() => {
    const request = new AbortController()
    const { start, end } = yearSpan(year, place)
    // The search takes the server some seconds, so years that are only passed by are not asked for.
    const timer = setTimeout(() => {
      latestLoad.current(start, end, request.signal)
        .then(answer => { if (!request.signal.aborted) setFound({ year, risings: answer.risings, leftOut: answer.heliacal_left_out, failed: false }) })
        .catch(() => { if (!request.signal.aborted) setFound({ year, risings: [], failed: true }) })
    }, found.year === null ? 0 : 400)
    return () => {
      clearTimeout(timer)
      request.abort()
    }
  }, [year, place])

  const { what, kinds } = SORTS.find(item => item.value === sort)
  const risings = found.risings.filter(({ kind }) => kind in kinds)
  const away = ({ utc }) => Math.abs(Date.parse(utc) - instant)
  const nearest = risings.reduce((best, item) => !best || away(item) < away(best) ? item : best, null)
  useEffect(() => {
    const row = list.current.querySelector('[data-nearest]')
    list.current.scrollTop = row ? row.offsetTop - list.current.clientHeight / 2 : 0
  }, [found, sort])
  // The panel may open where the window ends.
  useEffect(() => { root.current.parentElement.scrollIntoView({ block: 'nearest', behavior: 'smooth' }) }, [found])

  const ready = found.year === year
  return (
    <div ref={root}>
      <div className="flex justify-center pt-1 pb-1"><Choice name="Kind of rising and setting" options={SORTS} value={sort} onChange={setSort}/></div>
      <p className="py-1 text-center text-[10px] text-slate-500">{what}</p>
      {sort === 'heliacal' && <p className="pb-1 text-center text-[10px] text-slate-400">Dates are approximate, give or take a few days: they depend on the weather, the air and the eyes</p>}
      <YearChoice year={year} onChange={setYear}/>
      <div ref={list} aria-live="polite" aria-busy={!ready} className={'relative mt-2 pt-1 h-64 overflow-y-auto border-t border-white/10 ' + (ready ? '' : 'opacity-40')}>
        {risings.map(rising => {
          const local = localTime(Date.parse(rising.utc), place)
          const { month, day } = dateOf(local)
          const current = away(rising) < 60000
          return (
            <button key={rising.kind + rising.body + rising.utc} type="button" disabled={disabled || !ready} data-nearest={rising === nearest || undefined}
              aria-current={current || undefined} onClick={() => onPick({ ...rising, said: kinds[rising.kind] })}
              className={'w-full h-8 px-1.5 flex items-center gap-2 rounded text-start text-[11px] whitespace-nowrap hover:bg-white/10 ' + (current ? 'bg-white/10 text-white' : 'text-slate-300')}>
              <span className="w-12 rtl:w-16 text-end tabular-nums">{dayName(month, day)}</span>
              <span className="tabular-nums text-slate-500">{clockOf(local)}</span>
              <SkyMark name={rising.body} stars={stars} brightness={brightness}/>
              <span className="truncate">{rising.body}</span>
              <span className="ms-auto text-slate-400">{kinds[rising.kind]}</span>
            </button>
          )
        })}
        {!ready && !risings.length && <p className="p-1.5 text-[11px] text-slate-400">Calculating the year…</p>}
        {ready && sort === 'heliacal' && LEFT_OUT[found.leftOut] && <p className="p-1.5 text-[11px] text-slate-400">{LEFT_OUT[found.leftOut]}</p>}
        {ready && !found.failed && !risings.length && !(sort === 'heliacal' && found.leftOut === 'all') && <p className="p-1.5 text-[11px] text-slate-400">None in this year.</p>}
        {ready && found.failed && <p className="p-1.5 text-[11px] text-red-300">Could not load the risings. Try another year or open the list again.</p>}
      </div>
    </div>
  )
}

import { useEffect, useRef, useState } from 'react'
import { brightRetrograde } from '../utils/brightness'
import { clockOf, dateName, dateOf } from '../utils/calendar'
import { RETURNS } from '../utils/returns'
import { LATEST, localTime, yearSpan } from '../utils/time'
import { t } from '../i18n'
import Choice from './Choice'
import RetrogradeLetter from './RetrogradeLetter'
import YearChoice from './YearChoice'

const DAY = 86400000
const LIFE = 43000 * DAY // as long as the server answers for at once
const PLANETS = Object.keys(RETURNS).map(value => ({ value, label: value }))

/**
 * The moments when a planet is back where it was at the instant `birth`, by the clock of `place`: for Saturn and the Sun those of a
 * whole life, and for the Moon those of a year. The one nearest to `instant`, where the chart stands, is in the middle.
 * `load(body, from, to, signal)` gets them; `onPick(found)` is called with the chosen one. With `dayOnly` the hour of birth is not known.
 */
export default function ReturnList({ body, onBodyChange, birth, instant, place, zodiac, dayOnly, disabled, brightness, load, onPick }) {
  const [year, setYear] = useState(() => dateOf(localTime(Math.max(instant, birth), place)).year)
  const [found, setFound] = useState({ key: null, returns: [], failed: false })
  const list = useRef(null)
  const latestLoad = useRef(load)
  latestLoad.current = load

  const byYear = body === 'Moon'
  const lifeStart = instant < birth + LIFE ? birth : instant - LIFE / 2
  const { start, end } = byYear ? yearSpan(year, place) : { start: lifeStart, end: Math.min(lifeStart + LIFE, LATEST) }
  const key = [body, zodiac, start, end].join()
  useEffect(() => {
    const request = new AbortController()
    latestLoad.current(body, start, end, request.signal)
      .then(returns => { if (!request.signal.aborted) setFound({ key, returns, failed: false }) })
      .catch(() => { if (!request.signal.aborted) setFound({ key, returns: [], failed: true }) })
    return () => request.abort()
  }, [key])

  const ready = found.key === key
  const returns = found.returns.filter(item => item.body === body) // not those of the planet chosen before
  const away = ({ exact_utc }) => Math.abs(Date.parse(exact_utc) - instant)
  const nearest = returns.reduce((best, item) => !best || away(item) < away(best) ? item : best, null)
  useEffect(() => {
    const row = list.current.querySelector('[data-nearest]')
    list.current.scrollTop = row ? row.offsetTop - list.current.clientHeight / 2 : 0
  }, [found])

  const isToday = Math.abs(birth - Date.now()) < DAY
  return (
    <div>
      <div className="flex justify-center pt-1 pb-1"><Choice name="What returns" options={PLANETS} value={body} onChange={onBodyChange}/></div>
      <p className="py-1 text-center text-[10px] text-slate-400">{RETURNS[body].every}</p>
      {isToday && <p className="py-1 text-center text-[11px] text-slate-100">These are returns to the sky of today. Enter the birth date at the top first</p>}
      {dayOnly && <p className="py-1 text-center text-[11px] text-slate-300">The hour of birth is not known, so these moments are approximate</p>}
      {byYear && <YearChoice year={year} onChange={setYear}/>}
      <div ref={list} aria-live="polite" aria-busy={!ready} className={'relative mt-1 pt-1 h-56 overflow-y-auto border-t border-white/10 ' + (ready ? '' : 'opacity-40')}>
        {returns.map(item => {
          const local = localTime(Date.parse(item.exact_utc), place)
          const current = away(item) < 60000
          return (
            <button key={item.exact_utc} type="button" disabled={disabled || !ready} data-nearest={item === nearest || undefined} aria-current={current || undefined} onClick={() => onPick(item)}
              className={'w-full h-8 px-1.5 flex items-center gap-2.5 rounded text-start text-[11px] whitespace-nowrap hover:bg-white/10 ' + (current ? 'bg-white/10 text-white' : 'text-slate-300')}>
              <span className="min-w-[1.75rem] text-end tabular-nums text-slate-500">{item.number}</span>
              <span className="tabular-nums">{dateName(local)}</span>
              <span className="tabular-nums text-slate-500">{clockOf(local)}</span>
              {item.passes > 1 && <span className="ms-auto flex items-center gap-1.5 text-slate-400">{item.retrograde && <RetrogradeLetter color={brightRetrograde(brightness)}/>}{t`${item.pass} of ${item.passes}`}</span>}
            </button>
          )
        })}
        {!ready && !returns.length && <p className="p-1.5 text-[11px] text-slate-400">Calculating…</p>}
        {ready && !found.failed && !returns.length && <p className="p-1.5 text-[11px] text-slate-400">{byYear ? 'None in this year.' : 'None in the years of this calendar.'}</p>}
        {ready && found.failed && <p className="p-1.5 text-[11px] text-red-300">Could not load the returns. Open the list again.</p>}
      </div>
      <p className="pt-2 pb-1 border-t border-white/10 text-[10px] leading-snug text-slate-400">“One chart” shows a return with houses of its own, at the place of birth. “Transits” puts it around the birth chart.</p>
    </div>
  )
}

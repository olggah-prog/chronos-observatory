import { useEffect, useRef, useState } from 'react'
import { isClose } from '../utils/aspects'
import { brightRetrograde } from '../utils/brightness'
import { clockOf, dateName } from '../utils/calendar'
import { inRange, instantOf, localTime } from '../utils/time'
import SkyMark from './SkyMark'

const DAY = 86400000
const WIDEST = 0.5 // degrees, as on the server

/**
 * The parans of a day at the place of the chart: two bodies on the horizon or meridian at the same time.
 * It opens at the day of `instant`, by the clock of `place`. `load(from, to, signal)` gets the parans
 * between two instants; `onPick(paran)` is called with the chosen one. `stars` are those of the chart.
 */
export default function ParanList({ instant, place, stars, brightness, disabled, load, onPick }) {
  const [day, setDay] = useState(() => Math.floor(localTime(instant, place) / DAY) * DAY) // its midnight, as local time
  const [found, setFound] = useState({ day: null, parans: [], failed: false })
  const root = useRef(null)
  const latestLoad = useRef(load)
  latestLoad.current = load

  useEffect(() => {
    const request = new AbortController()
    latestLoad.current(instantOf(day, place), instantOf(day + DAY, place), request.signal)
      .then(parans => { if (!request.signal.aborted) setFound({ day, parans, failed: false }) })
      .catch(() => { if (!request.signal.aborted) setFound({ day, parans: [], failed: true }) })
    return () => request.abort()
  }, [day, place])

  // The panel may open where the window ends.
  useEffect(() => { root.current.parentElement.scrollIntoView({ block: 'nearest', behavior: 'smooth' }) }, [found])

  const ready = found.day === day
  const arrow = direction => (
    <button type="button" disabled={!inRange(instantOf(day + direction * DAY, place))} onClick={() => setDay(day + direction * DAY)}
      aria-label={direction < 0 ? 'Previous day' : 'Next day'}
      className="w-10 h-9 flex items-center justify-center text-slate-300 hover:text-slate-100 disabled:opacity-40">
      <svg viewBox="0 0 12 20" aria-hidden="true" className="w-2 h-3">
        <path d={direction < 0 ? 'M10 2L2 10l8 8' : 'M2 2l8 8-8 8'} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
      </svg>
    </button>
  )
  const side = (name, angle) => (
    <span className="flex-1 min-w-0 flex items-center gap-1">
      <SkyMark name={name} stars={stars} brightness={brightness}/>
      <span className="truncate" title={name}>{name}</span>
      <span className="text-[9px] text-slate-500">{angle}</span>
    </span>
  )
  return (
    <div ref={root}>
      <div className="time-row flex items-center justify-between">
        {arrow(-1)}
        <span className="text-[13px] tabular-nums text-slate-100">{dateName(day)}</span>
        {arrow(1)}
      </div>
      <p className="pb-2 text-center text-[10px] text-slate-500">Together on the horizon or meridian here, within {WIDEST}°</p>
      <div aria-live="polite" aria-busy={!ready} className={'h-72 overflow-y-auto pt-1 border-t border-white/10 ' + (ready ? '' : 'opacity-40')}>
        {found.parans.map(paran => {
          const { body1, angle1, body2, angle2, orb, middle_utc } = paran
          const current = Math.abs(Date.parse(middle_utc) - instant) < 60000
          return (
            <button key={[body1, angle1, body2, angle2].join()} type="button" disabled={disabled || !ready} aria-current={current || undefined} onClick={() => onPick(paran)}
              className={'w-full h-8 px-1.5 flex items-center gap-2 rounded text-start text-[11px] whitespace-nowrap hover:bg-white/10 ' + (current ? 'bg-white/10 text-white' : 'text-slate-300')}>
              <span className="tabular-nums text-slate-500">{clockOf(localTime(Date.parse(middle_utc), place))}</span>
              {side(body1, angle1)}
              {side(body2, angle2)}
              <span className="tabular-nums text-slate-100" style={isClose(paran, WIDEST) ? { color: brightRetrograde(brightness) } : undefined}>{orb.toFixed(2)}°</span>
            </button>
          )
        })}
        {ready && !found.failed && !found.parans.length && <p className="p-1.5 text-[11px] text-slate-400">None on this day.</p>}
        {ready && found.failed && <p className="p-1.5 text-[11px] text-red-300">Could not load the parans. Try another day or open the list again.</p>}
      </div>
    </div>
  )
}

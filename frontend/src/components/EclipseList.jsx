import { useEffect, useRef, useState } from 'react'
import { FIRST_YEAR, LAST_YEAR, clockOf, dateOf, monthName } from '../utils/calendar'
import { brightPlanet } from '../utils/brightness'
import { eclipseKind, eclipseSymbol } from '../utils/eclipse'
import { PLANET_META } from '../utils/planets'
import { localTime, yearSpan } from '../utils/time'
import AstroGlyph from './AstroGlyph'

const isYear = year => year >= FIRST_YEAR && year <= LAST_YEAR
const digitsOf = year => String(year < 1 ? 1 - year : year)
const eraOf = year => year < 1 ? 'BC' : 'AD'
const yearFrom = (digits, era) => era === 'BC' ? 1 - digits : +digits

// The year between two arrows. It can also be typed; a short one is taken with Enter or on leaving the box.
function YearChoice({ year, onChange }) {
  const [typed, setTyped] = useState(null) // null when nothing is being typed

  function take(digits) {
    setTyped(null)
    const next = yearFrom(digits, eraOf(year))
    if (+digits && isYear(next)) onChange(next)
  }

  function change(event) {
    const digits = event.target.value.replace(/\D/g, '').slice(0, 4)
    if (digits.length === 4 && isYear(yearFrom(digits, eraOf(year)))) take(digits)
    else setTyped(digits)
  }

  const arrow = direction => (
    <button type="button" disabled={!isYear(year + direction)} onClick={() => onChange(year + direction)}
      aria-label={direction < 0 ? 'Previous year' : 'Next year'}
      className="w-10 h-9 flex items-center justify-center text-slate-300 hover:text-slate-100 disabled:opacity-40">
      <svg viewBox="0 0 12 20" aria-hidden="true" className="w-2 h-3">
        <path d={direction < 0 ? 'M10 2L2 10l8 8' : 'M2 2l8 8-8 8'} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
      </svg>
    </button>
  )
  // The other era at the same number, or at its last year.
  const otherEra = Math.min(LAST_YEAR, Math.max(FIRST_YEAR, 1 - year))
  return (
    <div className="flex items-center justify-between">
      {arrow(-1)}
      <div className="flex items-center gap-1.5">
        <input type="text" inputMode="numeric" autoComplete="off" aria-label="Year" title="Type a year" value={typed ?? digitsOf(year)}
          onChange={change} onFocus={event => event.target.select()} onClick={event => event.target.select()}
          onKeyDown={event => { if (event.key === 'Enter' && typed) take(typed) }}
          onBlur={() => { if (typed !== null) take(typed) }}
          className="w-16 py-1 text-center text-[14px] tabular-nums text-slate-100 bg-[#091321] border border-white/15 rounded outline-none focus:border-white/40"/>
        <button type="button" onClick={() => { setTyped(null); onChange(otherEra) }} aria-label={`Era: ${eraOf(year)}`} title="Click to change between AD and BC (before our era)"
          className="px-1 rounded-sm text-[10px] text-slate-300 bg-white/10 hover:bg-white/20">
          {eraOf(year)}
        </button>
      </div>
      {arrow(1)}
    </div>
  )
}

/**
 * The solar and lunar eclipses of a year, by the clock of `place`. It opens at the year of `instant`,
 * where the chart stands. `load(from, to, signal)` gets the eclipses between two instants;
 * `onPick(eclipse)` is called with the chosen one.
 */
export default function EclipseList({ instant, place, brightness, disabled, load, onPick }) {
  const [year, setYear] = useState(() => dateOf(localTime(instant, place)).year)
  const [found, setFound] = useState({ year: null, eclipses: [], failed: false })
  const root = useRef(null)
  const latestLoad = useRef(load)
  latestLoad.current = load

  useEffect(() => {
    const request = new AbortController()
    const { start, end } = yearSpan(year, place)
    latestLoad.current(start, end, request.signal)
      .then(eclipses => { if (!request.signal.aborted) setFound({ year, eclipses, failed: false }) })
      .catch(() => { if (!request.signal.aborted) setFound({ year, eclipses: [], failed: true }) })
    return () => request.abort()
  }, [year, place])

  // The panel opens below the wheel, where the window often ends.
  useEffect(() => { root.current.parentElement.scrollIntoView({ block: 'nearest', behavior: 'smooth' }) }, [found])

  const ready = found.year === year
  return (
    <div ref={root}>
      <YearChoice year={year} onChange={setYear}/>
      {/* A year has from four to seven eclipses. */}
      <div aria-live="polite" aria-busy={!ready} className={'mt-2 pt-1 min-h-[136px] border-t border-white/10 ' + (ready ? '' : 'opacity-40')}>
        {found.eclipses.map(eclipse => {
          const local = localTime(Date.parse(eclipse.greatest_utc), place)
          const { month, day } = dateOf(local)
          const current = Math.abs(Date.parse(eclipse.greatest_utc) - instant) < 60000
          return (
            <button key={eclipse.greatest_utc} type="button" disabled={disabled || !ready} aria-current={current || undefined} onClick={() => onPick(eclipse)}
              className={'w-full h-8 px-1.5 flex items-center gap-2.5 rounded text-left text-[11px] whitespace-nowrap hover:bg-white/10 ' + (current ? 'bg-white/10 text-white' : 'text-slate-300')}>
              <AstroGlyph name={eclipse.body} size={20} color={brightPlanet(eclipse.body, PLANET_META[eclipse.body].color, brightness)}
                moonElongation={180} eclipse={eclipseSymbol(eclipse)} brightness={brightness}/>
              <span className="w-12 text-right tabular-nums">{day} {monthName(month)}</span>
              <span className="tabular-nums text-slate-500">{clockOf(local)}</span>
              <span className="ml-auto">{eclipseKind(eclipse)}</span>
            </button>
          )
        })}
        {ready && found.failed && <p className="p-1.5 text-[11px] text-red-300">Could not load the eclipses. Try another year or open the list again.</p>}
      </div>
    </div>
  )
}

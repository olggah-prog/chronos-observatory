import { useEffect, useRef, useState } from 'react'
import { clockOf, dateOf, dayName } from '../utils/calendar'
import { brightPlanet } from '../utils/brightness'
import { eclipseKind, eclipseSymbol } from '../utils/eclipse'
import { PLANET_META } from '../utils/planets'
import { localTime, yearSpan } from '../utils/time'
import AstroGlyph from './AstroGlyph'
import YearChoice from './YearChoice'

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

  // The panel may open where the window ends.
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
              className={'w-full h-8 px-1.5 flex items-center gap-2.5 rounded text-start text-[11px] whitespace-nowrap hover:bg-white/10 ' + (current ? 'bg-white/10 text-white' : 'text-slate-300')}>
              <AstroGlyph name={eclipse.body} size={20} color={brightPlanet(eclipse.body, PLANET_META[eclipse.body].color, brightness)}
                moonElongation={180} eclipse={eclipseSymbol(eclipse)} brightness={brightness}/>
              <span className="w-12 rtl:w-16 text-end tabular-nums">{dayName(month, day)}</span>
              <span className="tabular-nums text-slate-500">{clockOf(local)}</span>
              <span className="ms-auto">{eclipseKind(eclipse)}</span>
            </button>
          )
        })}
        {ready && found.failed && <p className="p-1.5 text-[11px] text-red-300">Could not load the eclipses. Try another year or open the list again.</p>}
      </div>
    </div>
  )
}

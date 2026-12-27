import { useState } from 'react'
import { FIRST_YEAR, LAST_YEAR } from '../utils/calendar'
import { t } from '../i18n'

const isYear = year => year >= FIRST_YEAR && year <= LAST_YEAR
const digitsOf = year => String(year < 1 ? 1 - year : year)
const eraOf = year => year < 1 ? 'BC' : 'AD'
const yearFrom = (digits, era) => era === 'BC' ? 1 - digits : +digits

// The year between two arrows. It can also be typed; a short one is taken with Enter or on leaving the box.
export default function YearChoice({ year, onChange }) {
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
    <div className="time-row flex items-center justify-between">
      {arrow(-1)}
      <div className="flex items-center gap-1.5">
        <input type="text" inputMode="numeric" autoComplete="off" aria-label="Year" title="Type a year" value={typed ?? digitsOf(year)}
          onChange={change} onFocus={event => event.target.select()} onClick={event => event.target.select()}
          onKeyDown={event => { if (event.key === 'Enter' && typed) take(typed) }}
          onBlur={() => { if (typed !== null) take(typed) }}
          className="w-16 py-1 text-center text-[14px] tabular-nums text-slate-100 bg-[#091321] border border-white/15 rounded outline-none focus:border-white/40"/>
        <button type="button" onClick={() => { setTyped(null); onChange(otherEra) }} aria-label={t`Era: ${eraOf(year)}`} title="Click to change between AD and BC (before our era)"
          className="px-1 rounded-sm text-[10px] text-slate-300 bg-white/10 hover:bg-white/20">
          {eraOf(year)}
        </button>
      </div>
      {arrow(1)}
    </div>
  )
}

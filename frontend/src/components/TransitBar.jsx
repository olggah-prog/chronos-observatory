import { neutralPart } from '../utils/brightness'
import { clockOf, dateName, localOf } from '../utils/calendar'

const MODES = [
  { value: false, label: 'One chart', hint: 'The chart of one moment' },
  { value: true, label: 'Transits', hint: 'The date and place above become the birth chart, and the planets of today move around it' },
]

const DAY = 86400000

// Two circles, with the one that is meant drawn stronger: the birth chart inside, the transits outside.
function Rings({ outer }) {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" className="w-4 h-4 shrink-0" fill="none" stroke="currentColor">
      <circle cx="8" cy="8" r="7" strokeWidth={outer ? 1.8 : 0.6} strokeOpacity={outer ? 1 : 0.5}/>
      <circle cx="8" cy="8" r="3.5" strokeWidth={outer ? 0.6 : 1.8} strokeOpacity={outer ? 0.5 : 1}/>
    </svg>
  )
}

/** Switches transits on and off, and says whose date is which while they are on. `transitTime` is the local time of the transits on the wheel. */
export default function TransitBar({ natal, transitTime, disabled, onChange, brightness }) {
  const on = Boolean(natal)
  // Someone who switches transits on before entering a birth date sees the same sky twice.
  const sameSky = on && Math.abs(Date.parse(natal.data.timestamp_utc) - Date.now()) < DAY
  const birth = on && localOf(natal.moment.datetime)
  const town = on && (natal.moment.clock.timeZone ? natal.moment.place.split(',')[0] : natal.moment.place) // the full name is in the form
  return (
    <div style={neutralPart(brightness)} className="flex flex-wrap items-center gap-x-5 gap-y-2 mb-3 pb-3 border-b border-white/10">
      <div role="group" aria-label="Kind of chart" className="flex rounded-full border border-slate-500/60 p-0.5">
        {MODES.map(({ value, label, hint }) => (
          <button key={label} type="button" title={hint} aria-pressed={on === value} disabled={disabled} onClick={() => onChange(value)}
            className={'px-3 py-1 rounded-full text-[11px] tracking-[0.12em] uppercase transition-colors ' + (on === value ? 'bg-slate-300/30 text-slate-100' : 'text-slate-400 hover:text-slate-200')}>
            {label}
          </button>
        ))}
      </div>
      {on && <>
        <span className="flex items-center gap-2 text-[11px] text-slate-300"><Rings/>
          {sameSky ? 'Enter the birth date and place above, then press Calculate' : `Birth, inside · ${dateName(birth)} ${clockOf(birth)} · ${town}`}</span>
        <span className="flex items-center gap-2 text-[11px] text-slate-300"><Rings outer/>Transits, outside · {dateName(transitTime)} {clockOf(transitTime)}</span>
      </>}
    </div>
  )
}

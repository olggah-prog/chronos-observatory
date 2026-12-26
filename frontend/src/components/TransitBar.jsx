import { neutralPart } from '../utils/brightness'
import { TRANSIT_ORBS } from '../utils/transits'
import Choice from './Choice'

const MODES = [
  { value: false, label: 'One chart', hint: 'The chart of one moment' },
  { value: true, label: 'Transits', hint: 'The date and place above become the birth chart, and the planets of today move around it' },
]

const DAY = 86400000

const ORBS = TRANSIT_ORBS.map(orb => ({ value: orb, label: `${orb}°`, hint: `Show aspects up to ${orb}° from exact` }))

/** Switches transits on and off, and sets their orb. `children` stand at the other end of the row. */
export default function TransitBar({ natal, orb, onOrbChange, disabled, onChange, brightness, children }) {
  const on = Boolean(natal)
  // Someone who switches transits on before entering a birth date sees the same sky twice.
  const sameSky = on && Math.abs(Date.parse(natal.data.timestamp_utc) - Date.now()) < DAY
  return (
    <div style={neutralPart(brightness)} className="relative z-[25] flex flex-wrap items-center gap-x-5 gap-y-2 mb-3 pb-3 border-b border-white/10">
      <div role="group" aria-label="Kind of chart" className="flex rounded-full border border-slate-500/60 p-0.5">
        {MODES.map(({ value, label, hint }) => (
          <button key={label} type="button" title={hint} aria-pressed={on === value} disabled={disabled} onClick={() => onChange(value)}
            className={'px-3 py-1 rounded-full text-[11px] tracking-[0.12em] uppercase transition-colors ' + (on === value ? 'bg-slate-300/30 text-slate-100' : 'text-slate-400 hover:text-slate-200')}>
            {label}
          </button>
        ))}
      </div>
      {on && (
        <div className="flex items-center gap-2 text-[11px] tracking-[0.12em] uppercase text-slate-100">
          Orb
          <Choice name="Orb of transits" options={ORBS} value={orb} onChange={onOrbChange}/>
        </div>
      )}
      {children && <div className="sm:ml-auto">{children}</div>}
      {sameSky && <span className="text-[11px] text-slate-300">Enter the birth date and place above, then press Calculate</span>}
    </div>
  )
}

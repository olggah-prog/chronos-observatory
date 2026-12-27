import { neutralPart } from '../utils/brightness'
import { TRANSIT_ORBS } from '../utils/transits'
import Choice from './Choice'

const MODES = [
  { value: 'one', label: 'One chart', hint: 'The chart of one moment' },
  { value: 'transits', label: 'Transits', hint: 'The date and place above become the birth chart, and the planets of today move around it' },
  { value: 'synastry', label: 'Synastry', hint: 'The charts of two people on one wheel, and the aspects between them' },
]

const DAY = 86400000

const ORBS = TRANSIT_ORBS.map(orb => ({ value: orb, label: `${orb}°`, hint: `Show aspects up to ${orb}° from exact` }))

/**
 * Chooses between one chart, transits and a synastry, and sets the orb of the last two. `mode` is what is chosen; a synastry
 * is on the wheel only when `natal` is there too. `children` stand at the other end of the row.
 */
export default function TransitBar({ mode, natal, orb, onOrbChange, disabled, onChange, brightness, children }) {
  const on = Boolean(natal)
  // Someone who switches transits on before entering a birth date sees the same sky twice.
  const isToday = on && Math.abs(Date.parse(natal.data.timestamp_utc) - Date.now()) < DAY
  const advice = mode === 'synastry'
    ? !on ? 'Choose the second person above, or enter the birth and press Calculate' : isToday && 'The first chart is the sky of today. Choose the first person above too'
    : isToday && 'Enter the birth date and place above, then press Calculate'
  return (
    <div style={neutralPart(brightness)} className="relative z-[25] flex flex-wrap items-center gap-x-5 gap-y-2 mb-3 pb-3 border-b border-white/10">
      <div role="group" aria-label="Kind of chart" className="flex rounded-full border border-slate-500/60 p-0.5">
        {MODES.map(({ value, label, hint }) => (
          <button key={label} type="button" title={hint} aria-pressed={mode === value} disabled={disabled} onClick={() => onChange(value)}
            className={'px-3 py-1 rounded-full text-[11px] tracking-[0.12em] uppercase transition-colors ' + (mode === value ? 'bg-slate-300/30 text-slate-100' : 'text-slate-400 hover:text-slate-200')}>
            {label}
          </button>
        ))}
      </div>
      {on && (
        <div className="flex items-center gap-2 text-[11px] tracking-[0.12em] uppercase text-slate-100">
          Orb
          <Choice name="Orb" options={ORBS} value={orb} onChange={onOrbChange}/>
        </div>
      )}
      {children && <div className="sm:ml-auto">{children}</div>}
      {advice && <span className="text-[11px] text-slate-300">{advice}</span>}
    </div>
  )
}

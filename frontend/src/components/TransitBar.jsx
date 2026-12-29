import { neutralPart } from '../utils/brightness'
import MovingChoice from './MovingChoice'

const MODES = [
  { value: 'one', label: 'One chart', hint: 'The chart of one moment' },
  { value: 'transits', label: 'Transits', hint: 'The date and place at the top become the birth chart, and the planets of today, its progressions or solar arcs move around it' },
  { value: 'synastry', label: 'Synastry', hint: 'The charts of two people on one wheel, and the aspects between them' },
]

const DAY = 86400000

/**
 * Chooses between one chart, transits and a synastry. `mode` is what is chosen; a synastry
 * is on the wheel only when `natal` is there too. `moving` is what moves around the birth chart, one of MOVING.
 * `children` stand at the other end of the row.
 */
export default function TransitBar({ mode, natal, moving, disabled, onChange, onMovingChange, brightness, children }) {
  const on = Boolean(natal)
  // Someone who switches transits on before entering a birth date sees the same sky twice.
  const isToday = on && Math.abs(Date.parse(natal.data.timestamp_utc) - Date.now()) < DAY
  const advice = mode === 'synastry'
    ? !on ? 'Choose the second person at the top, or enter the birth and press Calculate' : isToday && 'The first chart is the sky of today. Choose the first person at the top too'
    : isToday && 'Enter the birth date and place at the top, then press Calculate'
  return (
    <div style={neutralPart(brightness)} className="relative z-[35] flex flex-wrap items-center gap-x-4 gap-y-2 mb-3">
      <div role="group" aria-label="Kind of chart" className="flex rounded-full border border-slate-500/60 p-0.5">
        {MODES.map(({ value, label, hint }) => value === 'transits' && mode === value ? <MovingChoice key={label} value={moving} disabled={disabled} onChange={onMovingChange}/> : (
          <button key={label} type="button" title={hint} aria-pressed={mode === value} disabled={disabled} onClick={() => onChange(value)}
            className={'px-3 py-1 rounded-full text-[11px] tracking-[0.12em] uppercase transition-colors ' + (mode === value ? 'bg-slate-300/30 text-slate-100' : 'text-slate-400 hover:text-slate-200')}>
            {label}
          </button>
        ))}
      </div>
      {children && <div className="sm:ms-auto">{children}</div>}
      {advice && <span className="text-[11px] text-slate-300">{advice}</span>}
    </div>
  )
}

import { neutralPart } from '../utils/brightness'
import MovingChoice from './MovingChoice'

export const MODES = [
  { value: 'one', label: 'One chart', hint: 'The chart of one moment' },
  { value: 'transits' }, // a list, see MovingChoice
  { value: 'synastry', label: 'Synastry', hint: 'The charts of two people on one wheel, and the aspects between them' },
]

const DAY = 86400000

/** What to do next, if the chart is not yet the one that was meant. */
export function adviceFor(mode, natal) {
  const on = Boolean(natal)
  // Someone who switches transits on before entering a birth date sees the same sky twice.
  const isToday = on && Math.abs(Date.parse(natal.data.timestamp_utc) - Date.now()) < DAY
  return mode === 'synastry'
    ? !on ? 'Choose the second person at the top, or enter the birth and press Calculate' : isToday && 'The first chart is the sky of today. Choose the first person at the top too'
    : isToday && 'Enter the birth date and place at the top, then press Calculate'
}

/**
 * Chooses between one chart, forecasts (transits, progressions or the solar arc) and a synastry. `mode` is what is chosen; a synastry
 * is on the wheel only when `natal` is there too. `moving` is what moves around the birth chart, one of MOVING.
 * `synchronies` is { shown, onClick } of the button for the list of what fell together, or null where there is none; it changes nothing on the wheel.
 * A phone has all of this in PhoneMenu.
 * `children` stand at the other end of the row.
 */
export default function TransitBar({ mode, natal, moving, disabled, onChange, onMovingChange, periodsShown, onPeriods, japanShown, onJapan, synchronies, brightness, children }) {
  const advice = adviceFor(mode, natal)
  return (
    <div style={neutralPart(brightness)} className="relative z-[35] flex flex-wrap items-center gap-x-4 gap-y-2 mb-3">
      <div role="group" aria-label="Kind of chart" className="flex h-[34px] -my-0.5 rounded-full border border-slate-500/60 p-0.5">
        {MODES.map(({ value, label, hint }) => value === 'transits' ? <MovingChoice key={value} value={mode === value ? moving : undefined} disabled={disabled} onChange={kind => mode === value ? onMovingChange(kind) : onChange(value, kind)} periodsShown={periodsShown} onPeriods={onPeriods} japanShown={japanShown} onJapan={onJapan}/> : (
          <button key={label} type="button" title={hint} aria-pressed={mode === value} disabled={disabled} onClick={() => onChange(value)}
            className={'px-2 sm:px-2.5 py-1 rounded-full text-[11px] tracking-[0.06em] uppercase transition-colors ' + (mode === value ? 'bg-slate-300/30 text-slate-100' : 'text-slate-400 hover:text-slate-200')}>
            {label}
          </button>
        ))}
      </div>
      {/* Apart from the kinds of chart and golden, so that it is seen at once: Olga's wish. */}
      <div className={'flex h-[34px] -my-0.5 sm:-ms-2 rounded-full border border-[#e3c069]/60 p-0.5 ' + (synchronies ? '' : 'opacity-40')}>
        <button type="button" data-synchronies-button title="What fell together at this moment, in the sky and on the Earth" aria-pressed={Boolean(synchronies?.shown)} disabled={!synchronies} onClick={synchronies?.onClick}
          className={'px-2 sm:px-2.5 py-1 rounded-full text-[11px] tracking-[0.06em] uppercase text-[#e3c069] transition-colors ' + (synchronies?.shown ? 'bg-[#e3c069]/20' : 'enabled:hover:bg-[#e3c069]/10')}>Synchronies</button>
      </div>
      {children && <div className="sm:ms-auto">{children}</div>}
      {advice && <span className="text-[11px] text-slate-300">{advice}</span>}
    </div>
  )
}

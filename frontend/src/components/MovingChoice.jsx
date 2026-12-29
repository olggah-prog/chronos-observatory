import { MOVING } from '../utils/directions'
import Dropdown from './Dropdown'

/**
 * The part of the switch above the wheel for a birth chart with something moving around it. It says what that is, and its list
 * has the others: the transits, the progressions and the solar arc.
 */
export default function MovingChoice({ value, disabled, onChange }) {
  return (
    <Dropdown atLeft id="moving-panel" text={MOVING[value].label} panelLabel="What moves around the birth chart" panelClass="w-[17rem]" disabled={disabled}
      buttonClass="gap-1.5 px-3 py-1 rounded-full bg-slate-300/30 text-slate-100">
      {close => Object.entries(MOVING).map(([kind, { label, hint }]) => (
        <button key={kind} type="button" disabled={disabled} aria-pressed={value === kind} onClick={() => { close(); onChange(kind) }}
          className={'block w-full px-1.5 py-1.5 rounded text-start hover:bg-white/10 ' + (value === kind ? 'text-slate-100' : 'text-slate-300')}>
          <span className={'block text-[11px] tracking-[0.12em] uppercase underline-offset-4 ' + (value === kind ? 'underline' : '')}>{label}</span>
          <span className="block pt-1 text-[10px] leading-snug text-slate-400">{hint}</span>
        </button>
      ))}
    </Dropdown>
  )
}

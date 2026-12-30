import { MOVING } from '../utils/directions'
import Dropdown from './Dropdown'

/**
 * The part of the switch above the wheel for a birth chart with something moving around it. Its list has the transits, the
 * progressions and the solar arc, and below them the life periods, which `onPeriods` opens beside the wheel, and the heavy years of Japan, which `onJapan` opens there (without it there is no chart for them). `value` is the one on the wheel, which the button names too, or nothing for another kind of chart.
 */
export default function MovingChoice({ value, disabled, onChange, periodsShown, onPeriods, japanShown, onJapan }) {
  const text = value ? <span className="text-start"><span className="block leading-[13px]">Forecasts</span><span className="block text-[9px] leading-[11px] tracking-[0.08em]">{MOVING[value].label}</span></span> : 'Forecasts'
  return (
    <Dropdown atLeft id="moving-panel" text={text} panelLabel="What moves around the birth chart" panelClass="w-[17rem]" disabled={disabled}
      buttonClass={'gap-1.5 h-full px-2 sm:px-2.5 rounded-full transition-colors ' + (value ? 'bg-slate-300/30 text-slate-100' : 'text-slate-400')}>
      {close => [...Object.entries(MOVING).map(([kind, { label, hint }]) => (
        <button key={kind} type="button" disabled={disabled} aria-pressed={value === kind} onClick={() => { close(); onChange(kind) }}
          className={'block w-full px-1.5 py-1.5 rounded text-start hover:bg-white/10 ' + (value === kind ? 'text-slate-100' : 'text-slate-300')}>
          <span className={'block text-[11px] tracking-[0.12em] uppercase underline-offset-4 ' + (value === kind ? 'underline' : '')}>{label}</span>
          <span className="block pt-1 text-[10px] leading-snug text-slate-400">{hint}</span>
        </button>
      )), <button key="periods" type="button" disabled={disabled} aria-pressed={periodsShown} onClick={() => { close(); onPeriods() }}
          className={'block w-full mt-1 px-1.5 pt-2 pb-1.5 border-t border-white/10 rounded-b text-start hover:bg-white/10 ' + (periodsShown ? 'text-slate-100' : 'text-slate-300')}>
          <span className={'block text-[11px] tracking-[0.12em] uppercase underline-offset-4 ' + (periodsShown ? 'underline' : '')}>Life periods</span>
          <span className="block pt-1 text-[10px] leading-snug text-slate-400">The transits of a life on a strip of years: when Saturn, Uranus, Neptune and Pluto touch the birth planets</span>
        </button>, onJapan && <button key="japan" type="button" disabled={disabled} aria-pressed={japanShown} onClick={() => { close(); onJapan() }}
          className={'block w-full mt-1 px-1.5 pt-2 pb-1.5 border-t border-white/10 rounded-b text-start hover:bg-white/10 ' + (japanShown ? 'text-slate-100' : 'text-slate-300')}>
          <span className={'block text-[11px] tracking-[0.12em] uppercase underline-offset-4 ' + (japanShown ? 'underline' : '')}>Japanese years</span>
          <span className="block pt-1 text-[10px] leading-snug text-slate-400">The heavy years of a life in Japan: dangerous ages and three years of every twelve</span>
        </button>]}
    </Dropdown>
  )
}

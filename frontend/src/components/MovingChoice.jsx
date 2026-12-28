import { MOVING } from '../utils/directions'

/** Chooses what moves around the birth chart. It stands in the free corner at the top left of the wheel, and on a phone in a row above it. */
export default function MovingChoice({ value, disabled, onChange }) {
  return (
    <div role="group" aria-label="What moves around the birth chart" className="flex flex-wrap sm:flex-col items-start gap-x-4 sm:gap-y-0.5 pe-20 sm:pe-0">
      {Object.entries(MOVING).map(([kind, { label, hint }]) => (
        <button key={kind} type="button" title={hint} disabled={disabled} aria-pressed={value === kind} onClick={() => onChange(kind)}
          className={'py-1 text-[11px] tracking-[0.12em] uppercase text-start underline-offset-4 transition-colors ' + (value === kind ? 'text-slate-100 underline' : 'text-slate-400 hover:text-slate-200')}>
          {label}
        </button>
      ))}
    </div>
  )
}

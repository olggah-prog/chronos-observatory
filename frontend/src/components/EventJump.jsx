import { t } from '../i18n'

// A word between two small arrows, to the previous and the next event of that kind.
// Instead of the word there can be a drop-down list or a button, as `children`. With `wide`, the arrows stand at the ends of the row.
export default function EventJump({ label, what, wide, disabled, onJump, children }) {
  return (
    <div role="group" aria-label={label} className={'time-row flex items-center text-slate-300 ' + (wide ? 'justify-between' : '')}>
      {[-1, 1].map(direction => {
        const name = t(`${direction < 0 ? 'Previous' : 'Next'} ${what}`)
        return (
          <button key={direction} type="button" disabled={disabled} onClick={() => onJump(direction)} aria-label={name} title={name}
            className={'px-1.5 py-1.5 hover:text-slate-100 disabled:opacity-40 ' + (direction < 0 ? 'order-first' : 'order-last')}>
            <svg viewBox="0 0 12 20" aria-hidden="true" className="w-1.5 h-2.5">
              <path d={direction < 0 ? 'M10 2L2 10l8 8' : 'M2 2l8 8-8 8'} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
          </button>
        )
      })}
      {children || <span className="text-[11px] tracking-[0.12em] uppercase text-slate-100">{label}</span>}
    </div>
  )
}

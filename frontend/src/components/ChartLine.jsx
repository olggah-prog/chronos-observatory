import { Fragment } from 'react'
import ClearButton from './ClearButton'

/**
 * What the chart is of, in one line. `people` are those on the wheel, also events of history: { name, shown, onInfo, saved, onClear }. A click on a name
 * tells about it, if there is `onInfo`, and the cross takes it off the wheel. A click on the rest, `text`, opens the form with the date and the city.
 */
export default function ChartLine({ buttonRef, people, text, open, disabled, onClick }) {
  return (
    <div className={'flex items-center max-w-full min-w-0 rounded border text-xs text-slate-100 transition-colors hover:border-white/40 ' + (open ? 'border-white/40 bg-white/[0.06]' : 'border-white/15 bg-[#091321]')}>
      {people.map(({ name, shown, onInfo, saved, onClear }, index) => (
        <Fragment key={index}>
          {index > 0 && <span className="shrink-0 ps-1">—</span>}
          {onInfo
            ? <button type="button" onClick={onInfo} aria-pressed={shown} title="About this chart" className={'min-w-0 truncate ps-3.5 max-sm:ps-2.5 pe-1 py-1.5 underline underline-offset-4 hover:text-white hover:decoration-white ' + (shown ? 'decoration-white' : 'decoration-slate-500')}>{name}</button>
            : <span className="min-w-0 truncate ps-3.5 pe-1 py-1.5">{name}</span>}
          {onClear && <ClearButton saved={saved} disabled={disabled} onClick={onClear}/>}
        </Fragment>
      ))}
      <button ref={buttonRef} type="button" onClick={onClick} aria-expanded={open} aria-controls="chart-form" title="Change the date and the city"
        className={'flex items-center gap-3 max-sm:gap-2 min-w-0 pe-3.5 max-sm:pe-2.5 py-1.5 shrink-[99] ' + (people.length ? 'ps-1.5' : 'ps-3.5')}>
        <span className="truncate">{text}</span>
        <svg viewBox="0 0 10 6" aria-hidden="true" className={'shrink-0 w-2.5 h-1.5 text-slate-400 transition-transform ' + (open ? 'rotate-180' : '')}>
          <path d="M1 1l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.3"/>
        </svg>
      </button>
    </div>
  )
}

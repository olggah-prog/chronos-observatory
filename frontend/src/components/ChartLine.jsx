/** What the chart is of, in one line. A click opens the form with the date and the city. */
export default function ChartLine({ buttonRef, text, open, onClick }) {
  return (
    <button ref={buttonRef} type="button" onClick={onClick} aria-expanded={open} aria-controls="chart-form" title="Change the date and the city"
      className={'flex items-center gap-3 max-w-full min-w-0 px-3.5 py-1.5 rounded border text-xs text-slate-100 transition-colors hover:border-white/40 ' + (open ? 'border-white/40 bg-white/[0.06]' : 'border-white/15 bg-[#091321]')}>
      <span className="truncate">{text}</span>
      <svg viewBox="0 0 10 6" aria-hidden="true" className={'shrink-0 w-2.5 h-1.5 text-slate-400 transition-transform ' + (open ? 'rotate-180' : '')}>
        <path d="M1 1l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.3"/>
      </svg>
    </button>
  )
}

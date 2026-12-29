/** A quiet cross beside the name of the person or event on the wheel. `saved` is for a chart of one's own, which is not deleted. */
export default function ClearButton({ saved, disabled, onClick }) {
  const label = saved ? 'Take off the wheel. The saved chart stays' : 'Take off the wheel'
  return (
    <button type="button" onClick={onClick} disabled={disabled} aria-label={label} title={label} className="shrink-0 p-2 text-slate-400 hover:text-slate-100 disabled:opacity-40">
      <svg viewBox="0 0 12 12" aria-hidden="true" className="w-2.5 h-2.5"><path d="M1 1l10 10M11 1L1 11" stroke="currentColor" strokeWidth="1.3"/></svg>
    </button>
  )
}

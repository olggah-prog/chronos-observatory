/**
 * The small window in the column beside the wheel. It shows what has been chosen in the row above, and `onOpen` opens the same large: `more` are the words for that.
 * Where the large one is a page of its own, `href` leads there. `onHide` closes it.
 */
export default function BesideWindow({ title, label, more, href, onOpen, onHide, className = '', children }) {
  const link = 'inline-block mt-2 py-1 text-[11px] text-slate-400 underline underline-offset-2 hover:text-slate-100'
  return (
    <section aria-label={label || title} className={'border border-white/10 rounded p-4 bg-[#0a121d] ' + className}>
      <div className="flex items-start justify-between gap-3 mb-3 text-[9px] tracking-[0.25em] text-slate-500 uppercase">
        <span>{title}</span>
        <button type="button" onClick={onHide} aria-label="Close" title="Close" className="-m-2 p-2 text-slate-400 hover:text-slate-100">
          <svg viewBox="0 0 12 12" aria-hidden="true" className="w-2.5 h-2.5"><path d="M1 1l10 10M11 1L1 11" stroke="currentColor" strokeWidth="1.3"/></svg>
        </button>
      </div>
      {children}
      <div className="text-center">{href ? <a href={href} className={link}>{more}</a> : <button type="button" onClick={onOpen} className={link}>{more}</button>}</div>
    </section>
  )
}

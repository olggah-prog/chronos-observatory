export const PICTURE = 'relative shrink min-h-[8rem] '

/**
 * The small window in the column beside the wheel. It shows what has been chosen in the row above, and `onOpen` opens the same large: `more` are the words for that, if there is a large one.
 * Where the large one is a page of its own, `href` leads there. `also` is another link beside that one. `onHide` closes it.
 * It is no taller than its room in BesideColumn, unless it is `whole`: the child with PICTURE gives way, and the rest keeps its height.
 */
export default function BesideWindow({ box, whole, title, label, more, also, href, onOpen, onHide, className = '', children }) {
  const link = 'inline-block py-1 text-[11px] text-slate-400 underline underline-offset-2 hover:text-slate-100'
  return (
    <section ref={box} aria-label={label || title} style={whole ? undefined : { maxHeight: 'var(--beside-room)' }} className={'flex flex-col overflow-y-auto border border-white/10 rounded p-4 bg-[#0a121d] ' + className}>
      <div className="flex items-start justify-between gap-3 mb-3 text-[9px] tracking-[0.25em] text-slate-500 uppercase">
        <span>{title}</span>
        <button type="button" onClick={onHide} aria-label="Close" title="Close" className="-m-2 p-2 text-slate-400 hover:text-slate-100">
          <svg viewBox="0 0 12 12" aria-hidden="true" className="w-2.5 h-2.5"><path d="M1 1l10 10M11 1L1 11" stroke="currentColor" strokeWidth="1.3"/></svg>
        </button>
      </div>
      {children}
      {(more || also) && <div className="mt-2 flex flex-wrap justify-center gap-x-5">{also}{more && (href ? <a href={href} className={link}>{more}</a> : <button type="button" onClick={onOpen} className={link}>{more}</button>)}</div>}
    </section>
  )
}

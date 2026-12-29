import { Children } from 'react'
import { usePane } from './Pane'

export const PICTURE = 'relative shrink min-h-[8rem] '

/**
 * The small window in the column beside the wheel. It shows what has been chosen in the row above, and `onOpen` opens the same large: `more` are the words for that, if there is a large one.
 * Where the large one is a page of its own, `href` leads there. `also` is another link beside that one. `onHide` closes it.
 * It is no taller than its room in BesideColumn, unless it is `whole`: the child with PICTURE gives way, and the rest keeps its height.
 * On a phone it fills its pane: a click on the title chooses something else for it, and with `inRow` the picture stands beside the words.
 */
export default function BesideWindow({ box, whole, title, label, more, also, href, onOpen, onHide, inRow, className = '', children }) {
  const pane = usePane()
  const link = 'inline-block py-1 text-[11px] text-slate-400 underline underline-offset-2 hover:text-slate-100'
  if (pane) {
    const parts = Children.toArray(children)
    const picture = inRow && parts.find(({ props }) => props?.className?.includes(PICTURE))
    const button = 'shrink-0 w-10 h-9 flex items-center justify-center text-slate-300'
    const large = <svg viewBox="0 0 14 14" aria-hidden="true" className="w-3 h-3"><path d="M8.5 1H13v4.5M13 1L8 6M5.5 13H1V8.5M1 13l5-5" fill="none" stroke="currentColor" strokeWidth="1.2"/></svg>
    return (
      <section ref={box} aria-label={label || title} className="h-full flex flex-col text-slate-100">
        <div className="shrink-0 flex items-center">
          <button type="button" onClick={pane.onChoose} title="Show something else here" className="flex-1 min-w-0 h-9 flex items-center gap-2 text-start text-[10px] tracking-[0.15em] uppercase text-slate-300">
            <span className="truncate">{title}</span>
            <svg viewBox="0 0 10 6" aria-hidden="true" className="shrink-0 w-2.5 h-1.5"><path d="M1 1l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.3"/></svg>
          </button>
          {more && (href ? <a href={href} aria-label={more} title={more} className={button}>{large}</a> : <button type="button" onClick={onOpen} aria-label={more} title={more} className={button}>{large}</button>)}
          {pane.onSwap && <button type="button" onClick={pane.onSwap} aria-label="Swap the two halves" title="Swap the two halves" className={button}>
            <svg viewBox="0 0 14 14" aria-hidden="true" className="w-3.5 h-3.5"><path d="M4 13V1.5M1 4.5l3-3 3 3M10 1v11.5M7 9.5l3 3 3-3" fill="none" stroke="currentColor" strokeWidth="1.2"/></svg>
          </button>}
          <button type="button" onClick={onHide} aria-label="Close" title="Close" className={button + ' -me-3'}>
            <svg viewBox="0 0 12 12" aria-hidden="true" className="w-2.5 h-2.5"><path d="M1 1l10 10M11 1L1 11" stroke="currentColor" strokeWidth="1.3"/></svg>
          </button>
        </div>
        {picture ? <div className="flex-1 min-h-0 flex gap-3 pb-1">
          <div className="pane-picture w-1/2 shrink-0">{picture}</div>
          <div className="flex-1 min-w-0 overflow-y-auto">{parts.filter(part => part !== picture)}{also}</div>
        </div> : <div className="flex-1 min-h-0 flex flex-col overflow-y-auto pb-1">{children}{also && <div className="text-center">{also}</div>}</div>}
      </section>
    )
  }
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

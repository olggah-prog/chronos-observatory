import { useEffect, useRef, useState } from 'react'
import { neutralPart } from '../utils/brightness'
import LifePeriods from './LifePeriods'
import { t } from '../i18n'

const spanNow = () => window.innerWidth < 700 ? 4 : 12 // years

/** The life periods over the page, with more years where the screen is wide. A day that is chosen closes it. What else it is given goes to LifePeriods. */
export default function PeriodsWindow({ name, onPick, onClose, ...rest }) {
  const dialog = useRef(null)
  const [span, setSpan] = useState(spanNow)
  useEffect(() => {
    dialog.current.showModal()
    const resize = () => setSpan(spanNow())
    window.addEventListener('resize', resize)
    return () => window.removeEventListener('resize', resize)
  }, [])
  const close = () => dialog.current.close()
  return (
    <dialog ref={dialog} aria-label="Life periods" onClose={onClose} onClick={event => { if (event.target === dialog.current) close() }} style={neutralPart(rest.brightness)}
      className="m-auto p-0 w-[60rem] max-w-[calc(100vw-1.5rem)] max-h-[calc(100dvh-1.5rem)] rounded border border-white/15 bg-[#050b14] text-start text-slate-100 backdrop:bg-black/70">
      <div className="p-4 flex flex-col max-h-[calc(100dvh-1.75rem)] max-sm:h-full max-sm:max-h-full">
        <div className="flex items-start justify-between gap-4 mb-2">
          <h2 className="text-[13px] tracking-[0.12em] uppercase">{name ? t`Life periods · ${name}` : 'Life periods'}</h2>
          <button type="button" onClick={close} aria-label="Close" className="window-close -m-2 p-2 text-slate-400 hover:text-slate-100">
            <svg viewBox="0 0 12 12" aria-hidden="true" className="w-3.5 h-3.5"><path d="M1 1l10 10M11 1L1 11" stroke="currentColor" strokeWidth="1.3"/></svg>
          </button>
        </div>
        <LifePeriods {...rest} span={span} onPick={(at, period) => { onPick(at, period); close() }} className="min-h-[8rem] overflow-y-auto"/>
      </div>
    </dialog>
  )
}

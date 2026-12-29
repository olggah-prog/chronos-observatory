import { useEffect, useRef } from 'react'
import { neutralPart } from '../utils/brightness'
import Synchronies from './Synchronies'
import { t } from '../i18n'

const LEADS_AWAY = ['onPerson', 'onEvent', 'onWeather'] // what these open would be behind the window

/** The synchronies over the page, the sky and the Earth side by side. A date moves the wheel under it, and the list goes there too. What else it is given goes to Synchronies. */
export default function SynchroniesWindow({ date, onClose, ...rest }) {
  const dialog = useRef(null)
  useEffect(() => dialog.current.showModal(), [])
  const close = () => dialog.current.close()
  const closing = Object.fromEntries(LEADS_AWAY.map(name => [name, value => { rest[name](value); close() }]))
  return (
    <dialog ref={dialog} aria-label="Synchronies" onClose={onClose} onClick={event => { if (event.target === dialog.current) close() }} style={neutralPart(rest.brightness)}
      className="m-auto p-0 w-[60rem] max-w-[calc(100vw-1.5rem)] max-h-[calc(100dvh-1.5rem)] rounded border border-white/15 bg-[#050b14] text-start text-slate-100 backdrop:bg-black/70">
      <div className="p-4 flex flex-col max-h-[calc(100dvh-1.75rem)] max-sm:h-full max-sm:max-h-full">
        <div className="flex items-start justify-between gap-4 mb-3">
          <h2 className="text-[13px] tracking-[0.12em] uppercase">{t`Synchronies · ${date}`}</h2>
          <button type="button" onClick={close} aria-label="Close" className="window-close -m-2 p-2 text-slate-400 hover:text-slate-100">
            <svg viewBox="0 0 12 12" aria-hidden="true" className="w-3.5 h-3.5"><path d="M1 1l10 10M11 1L1 11" stroke="currentColor" strokeWidth="1.3"/></svg>
          </button>
        </div>
        <Synchronies {...rest} {...closing} large className="min-h-[8rem] overflow-y-auto pe-2"/>
      </div>
    </dialog>
  )
}

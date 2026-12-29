import { useEffect, useRef } from 'react'
import { neutralPart } from '../utils/brightness'
import CycleList from './CycleList'

/** The cycles over the page, where there is no room beside the wheel. The close of a large figure in it comes here too. What else it is given goes to CycleList. */
export default function CyclesWindow({ onPick, onClose, ...list }) {
  const dialog = useRef(null)
  useEffect(() => dialog.current.showModal(), [])
  const close = () => dialog.current.close()
  return (
    <dialog ref={dialog} aria-label="Cycles" onClose={event => { if (event.target === dialog.current) onClose() }} onClick={event => { if (event.target === dialog.current) close() }} style={neutralPart(list.brightness)}
      className="m-auto p-0 w-[26rem] max-w-[calc(100vw-1.5rem)] max-h-[calc(100dvh-1.5rem)] rounded border border-white/15 bg-[#050b14] text-start text-slate-100 backdrop:bg-black/70">
      <div className="p-4">
        <div className="flex items-start justify-between gap-4 mb-3">
          <h2 className="text-[13px] tracking-[0.12em] uppercase">Cycles</h2>
          <button type="button" onClick={close} aria-label="Close" className="window-close -m-2 p-2 text-slate-400 hover:text-slate-100">
            <svg viewBox="0 0 12 12" aria-hidden="true" className="w-3.5 h-3.5"><path d="M1 1l10 10M11 1L1 11" stroke="currentColor" strokeWidth="1.3"/></svg>
          </button>
        </div>
        <CycleList {...list} onPick={instant => { onPick(instant); close() }}/>
      </div>
    </dialog>
  )
}

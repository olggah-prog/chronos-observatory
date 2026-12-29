import { useEffect, useRef, useState } from 'react'
import { neutralPart } from '../utils/brightness'

/** A window over the page with one square picture, as large as the screen allows with `room` pixels left for the words
 *  around it. `children(size, close)` gives what is in it. */
export default function PictureWindow({ title, note, label, room, brightness, onClose, children }) {
  const dialog = useRef(null)
  const fitting = () => Math.floor(Math.max(220, Math.min(620, window.innerWidth - (window.innerWidth < 640 ? 32 : 48), window.innerHeight - room)))
  const [size, setSize] = useState(fitting)

  useEffect(() => {
    dialog.current.showModal()
    const resize = () => setSize(fitting())
    window.addEventListener('resize', resize)
    return () => window.removeEventListener('resize', resize)
  }, [])

  const close = () => dialog.current.close()
  return (
    <dialog ref={dialog} aria-label={label} onClose={onClose} onClick={event => { if (event.target === dialog.current) close() }}
      style={neutralPart(brightness)} className="m-auto p-0 max-w-none max-h-none rounded border border-white/15 bg-[#050b14] text-slate-100 backdrop:bg-black/70">
      <div className="p-4 mx-auto" style={{ width: size + 32 }}>
        <div className="flex items-start justify-between gap-4 mb-3">
          <div>
            <h2 className="text-[13px] tracking-[0.12em] uppercase">{title}</h2>
            <p className="mt-0.5 text-[11px] text-slate-400">{note}</p>
          </div>
          <button type="button" onClick={close} aria-label="Close" className="window-close -m-2 p-2 text-slate-400 hover:text-slate-100">
            <svg viewBox="0 0 12 12" aria-hidden="true" className="w-3.5 h-3.5"><path d="M1 1l10 10M11 1L1 11" stroke="currentColor" strokeWidth="1.3"/></svg>
          </button>
        </div>
        {children(size, close)}
      </div>
    </dialog>
  )
}

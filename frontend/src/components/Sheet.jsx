import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { neutralPart } from '../utils/brightness'

const SheetContext = createContext(null)

/** What a menu needs to know when it stands in a sheet: { openId, setOpenId, close }; null elsewhere. */
export const useSheet = () => useContext(SheetContext)

/**
 * The lower part of a phone's screen with the menus of one button of PhoneTabs. The wheel above it stays in sight and can
 * be touched, so that a change is seen at once. The menus are rows that unfold in place, one at a time, see Dropdown.
 */
export default function Sheet({ title, brightness, onClose, children }) {
  const [openId, setOpenId] = useState(null)
  const menus = useMemo(() => ({ openId, setOpenId, close: onClose }), [openId, onClose])

  useEffect(() => {
    const onKeyDown = event => { if (event.key === 'Escape') onClose() }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  return createPortal(
    <section aria-label={title} id="phone-sheet" style={{ ...neutralPart(brightness), bottom: 'calc(var(--tabs) + env(safe-area-inset-bottom))' }}
      className="fixed z-50 inset-x-0 max-h-[46svh] flex flex-col rounded-t-2xl border-t border-white/15 bg-[#0b1726] text-slate-100 shadow-[0_-12px_30px_rgba(0,0,0,0.5)]">
      <div className="shrink-0 flex items-center justify-between ps-5 pe-2 pt-1">
        <h2 className="text-[10px] tracking-[0.25em] uppercase text-slate-400">{title}</h2>
        <button type="button" onClick={onClose} aria-label="Close" className="w-11 h-10 flex items-center justify-center text-slate-300">
          <svg viewBox="0 0 12 12" aria-hidden="true" className="w-3 h-3"><path d="M1 1l10 10M11 1L1 11" stroke="currentColor" strokeWidth="1.3"/></svg>
        </button>
      </div>
      <div className="sheet-rows min-h-0 overflow-y-auto overscroll-contain px-5 pb-4">
        <SheetContext.Provider value={menus}>{children}</SheetContext.Provider>
      </div>
    </section>, document.body)
}

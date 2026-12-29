import { useEffect, useRef, useState } from 'react'
import { useSheet } from './Sheet'

// A button with an arrow that opens a panel. The panel is placed against the nearest
// positioned ancestor, the whole group of controls, so it cannot leave the screen.
// With `below`, a small panel opens right under its own button instead. With `center`, it opens in the
// middle under the button, or on a phone under the whole group.
// With `atRight`, its right end is under that of the button, and with `atLeft` its left end.
// `buttonClass` gives the button another look.
// In a sheet on a phone it is a row of the whole width, and the panel unfolds under it.
// `children` can be a function; it gets the one that closes the panel.
export default function Dropdown({ id, text, buttonLabel, panelLabel, panelClass, buttonClass, below, center, atRight, atLeft, disabled, children }) {
  const sheet = useSheet()
  const [openAlone, setOpenAlone] = useState(false)
  const open = sheet ? sheet.openId === id : openAlone
  const setOpen = value => sheet ? sheet.setOpenId(value ? id : null) : setOpenAlone(value)
  const root = useRef(null)
  const opener = useRef(null)

  useEffect(() => {
    if (!open || sheet) return // a sheet stays open while the wheel is touched
    const onPointerDown = event => {
      if (!root.current.contains(event.target)) setOpen(false)
    }
    const onKeyDown = event => {
      if (event.key !== 'Escape') return
      setOpen(false)
      opener.current.focus()
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open, sheet])

  // What has unfolded in a sheet is seen from its first row.
  useEffect(() => { if (open && sheet) opener.current.scrollIntoView({ block: 'start' }) }, [open, sheet])

  const place = atRight ? 'end-0' : atLeft ? 'start-0' : center ? 'left-1/2 -translate-x-1/2' : below ? 'end-0 sm:end-auto sm:start-0' : 'start-0 lg:start-auto lg:end-0'
  const look = 'text-[11px] tracking-[0.12em] uppercase ' + (buttonClass ? buttonClass : center || atRight || atLeft ? 'gap-1.5 py-1.5 text-slate-100' : text ? 'gap-2 xl:gap-1.5 py-1.5 lg:ps-3 xl:ps-1 text-slate-100' : 'gap-2 p-2 xl:px-1 text-slate-400')

  function close() {
    if (sheet) return sheet.close()
    setOpen(false)
    opener.current.focus({ preventScroll: true })
  }

  if (sheet) return (
    <div ref={root} className="sheet-menu flex flex-wrap items-center w-full">
      <button ref={opener} type="button" disabled={disabled} aria-label={buttonLabel} aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}
        className="flex-1 flex items-center justify-between gap-3 min-h-11 text-start text-[12px] tracking-[0.12em] uppercase text-slate-100 disabled:opacity-40">
        {text}
        <svg viewBox="0 0 10 6" aria-hidden="true" className={'shrink-0 w-2.5 h-1.5 me-1 text-slate-400 transition-transform ' + (open ? 'rotate-180' : '')}>
          <path d="M1 1l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.3"/>
        </svg>
      </button>
      {open && <div id={id} role="group" aria-label={panelLabel} className="order-last basis-full min-w-0 pb-3">{typeof children === 'function' ? children(close) : children}</div>}
    </div>
  )

  return (
    <div ref={root} className={'flex items-center gap-1 ' + (below || atRight || atLeft ? 'relative' : center ? 'sm:relative' : '')}>
      <button ref={opener} type="button" disabled={disabled} aria-label={buttonLabel} aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}
        className={'flex items-center hover:text-slate-100 disabled:opacity-40 ' + look}>
        {text}
        <svg viewBox="0 0 10 6" aria-hidden="true" className={'w-2.5 h-1.5 transition-transform ' + (open ? 'rotate-180' : '')}>
          <path d="M1 1l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.3"/>
        </svg>
      </button>
      {open && (
        <div id={id} role="group" aria-label={panelLabel}
          className={'absolute z-20 ' + place + ' top-full mt-1 px-3 py-2 rounded border border-white/15 bg-[#0b1726] shadow-xl ' + panelClass}>
          {typeof children === 'function' ? children(close) : children}
        </div>
      )}
    </div>
  )
}

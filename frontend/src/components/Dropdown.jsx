import { useEffect, useRef, useState } from 'react'

// A button with an arrow that opens a panel. The panel is placed against the nearest
// positioned ancestor, the whole group of controls, so it cannot leave the screen.
// With `below`, a small panel opens right under its own button instead.
export default function Dropdown({ id, text, buttonLabel, panelLabel, panelClass, below, before, children }) {
  const [open, setOpen] = useState(false)
  const root = useRef(null)
  const opener = useRef(null)

  useEffect(() => {
    if (!open) return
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
  }, [open])

  return (
    <div ref={root} className={'flex items-center gap-1 ' + (below ? 'relative' : '')}>
      {before}
      <button ref={opener} type="button" aria-label={buttonLabel} aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}
        className={'flex items-center gap-2 text-[11px] tracking-[0.12em] uppercase hover:text-slate-100 ' + (text ? 'py-1.5 lg:pl-3 text-slate-100' : 'p-2 text-slate-400')}>
        {text}
        <svg viewBox="0 0 10 6" aria-hidden="true" className={'w-2.5 h-1.5 transition-transform ' + (open ? 'rotate-180' : '')}>
          <path d="M1 1l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.3"/>
        </svg>
      </button>
      {open && (
        <div id={id} role="group" aria-label={panelLabel}
          className={'absolute z-20 ' + (below ? 'right-0 sm:right-auto sm:left-0' : 'left-0 lg:left-auto lg:right-0') + ' top-full mt-1 px-3 py-2 rounded border border-white/15 bg-[#0b1726] shadow-xl ' + panelClass}>
          {children}
        </div>
      )}
    </div>
  )
}

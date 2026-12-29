import { createPortal } from 'react-dom'
import { neutralPart } from '../utils/brightness'

const ICONS = {
  wheel: <><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5.5"/><path d="M12 3v3.5M12 17.5V21M3 12h3.5M17.5 12H21"/></>,
  sky: <><circle cx="9.5" cy="12" r="6.5"/><path d="M13.5 6.9a6.5 6.5 0 1 1 0 10.2"/></>,
  synchronies: <><path d="M3 12h18M12 6.5v11"/><circle cx="12" cy="5" r="1.8"/><circle cx="12" cy="19" r="1.8"/></>, // one moment above the horizon and below it
  menu: <path d="M4 6h16M4 12h16M4 18h16"/>,
}

/** The row of buttons at the bottom of a phone's screen, in reach of the thumb. `tabs` are { id, label, pressed, disabled, golden, onClick }. */
export default function PhoneTabs({ tabs, brightness }) {
  return createPortal(
    <nav aria-label="Menus" style={{ ...neutralPart(brightness), paddingBottom: 'env(safe-area-inset-bottom)' }} className="fixed z-50 inset-x-0 bottom-0 border-t border-white/10 bg-[#07101c]">
      <div className="flex h-[var(--tabs)]">
        {tabs.map(({ id, label, pressed, disabled, golden, onClick }) => (
          <button key={id} type="button" aria-pressed={pressed} disabled={disabled} onClick={onClick}
            className={'flex-1 min-w-0 flex flex-col items-center justify-center gap-1 disabled:opacity-40 ' + (golden ? 'text-[#e3c069]' : pressed ? 'text-white' : 'text-slate-400')}>
            <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" className="w-[22px] h-[22px]">{ICONS[id]}</svg>
            <span className="max-w-full truncate text-[10px] tracking-[0.04em]">{label}</span>
          </button>
        ))}
      </div>
    </nav>, document.body)
}

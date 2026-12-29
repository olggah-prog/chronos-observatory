import { usePhone } from '../hooks/usePhone'
import LanguageChoice from './LanguageChoice'

/** The top of a page that is not the cosmogram. On a phone it is a low bar that stays in sight, with the way back; the language is chosen in the menu there. */
export default function PageHeader({ title, note }) {
  if (usePhone()) return (
    <header className="sticky top-0 z-30 h-12 px-2 grid grid-cols-[1fr_auto_1fr] items-center border-b border-white/10 bg-[#070e18]">
      <a href="/cosmogram" className="justify-self-start h-12 px-3 flex items-center gap-2 text-[13px] text-slate-200">
        <svg viewBox="0 0 8 14" aria-hidden="true" className="w-2 h-3.5 rtl:-scale-x-100"><path d="M7 1L1 7l6 6" fill="none" stroke="currentColor" strokeWidth="1.4"/></svg>
        <span>Wheel</span>
      </a>
      <h1 className="text-[13px] tracking-[0.18em] text-white">{title}</h1>
    </header>
  )
  return (
    <header className="max-w-7xl mx-auto px-5 py-5 flex items-center justify-between border-b border-white/10">
      <div>
        <div className="text-[10px] tracking-[0.38em] text-slate-300 uppercase">Synchro Observatory</div>
        <h1 className="text-xl sm:text-2xl tracking-[0.18em] text-white mt-1">{title}</h1>
        <p className="text-[9px] tracking-[0.2em] text-slate-500 uppercase mt-1">{note}</p>
      </div>
      <div className="flex flex-col-reverse sm:flex-row items-end sm:items-center gap-x-5 gap-y-1">
        <LanguageChoice/>
        <a href="/cosmogram" className="text-[9px] tracking-[0.18em] text-slate-500 hover:text-slate-200 uppercase whitespace-nowrap">← Cosmogram</a>
      </div>
    </header>
  )
}

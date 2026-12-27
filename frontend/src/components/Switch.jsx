export default function Switch({ on, onChange, disabled, children }) {
  return (
    <button type="button" role="switch" aria-checked={on} disabled={disabled} onClick={() => onChange(!on)}
      className={'flex items-center gap-2 py-1.5 text-[11px] tracking-[0.12em] uppercase disabled:opacity-40 ' + (on ? 'text-slate-100' : 'text-slate-400')}>
      <span className={'relative w-7 h-4 rounded-full border transition-colors ' + (on ? 'bg-slate-300/30 border-slate-300/60' : 'border-slate-500/60')}>
        <span className={'absolute top-[2px] start-[2px] w-2.5 h-2.5 rounded-full transition-transform ' + (on ? 'translate-x-3 rtl:-translate-x-3 bg-slate-100' : 'bg-slate-500')}/>
      </span>
      {children}
    </button>
  )
}

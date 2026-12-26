/** One of a few options, side by side. `options` are { value, label, hint, disabled }. */
export default function Choice({ name, options, value, onChange }) {
  return (
    <div role="group" aria-label={name} className="flex rounded-full border border-slate-500/60 p-0.5">
      {options.map(option => (
        <button key={option.value} type="button" title={option.hint} disabled={option.disabled} aria-pressed={value === option.value} onClick={() => onChange(option.value)}
          className={'px-3 lg:px-2 py-1 rounded-full text-[11px] tracking-[0.12em] uppercase transition-colors disabled:opacity-40 ' + (value === option.value ? 'bg-slate-300/30 text-slate-100' : 'text-slate-400 hover:text-slate-200')}>
          {option.label}
        </button>
      ))}
    </div>
  )
}

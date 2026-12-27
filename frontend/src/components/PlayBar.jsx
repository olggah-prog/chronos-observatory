/** A play button with a slider. `play` is from usePlay(), `label` says what the slider moves and `text` where it stands. */
export default function PlayBar({ play: { part, playing, move, toggle }, disabled, name, label, text, children }) {
  return (
    <div className="time-row mt-3 mx-auto max-w-[420px] flex items-center gap-3">
      <button type="button" disabled={disabled} onClick={toggle} aria-label={playing ? 'Stop' : name} className="w-9 h-9 shrink-0 flex items-center justify-center rounded-full border border-slate-500/60 text-slate-100 hover:bg-white/10 disabled:opacity-40">
        <svg viewBox="0 0 12 12" aria-hidden="true" className="w-3 h-3" fill="currentColor"><path d={playing ? 'M2 1h3v10H2zM7 1h3v10H7z' : 'M2.5 0.5l9 5.5-9 5.5z'}/></svg>
      </button>
      <input type="range" min="0" max="1" step="0.001" value={part} disabled={disabled} onChange={event => move(Number(event.target.value))}
        aria-label={label} aria-valuetext={text} className="quiet-range" style={{ flex: 1, minWidth: 0 }}/>
      {children}
    </div>
  )
}

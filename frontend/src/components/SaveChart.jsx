import { useState } from 'react'

/** Asks for a name. `onSave(name)` says whether the chart could be saved; `check()` whether it is complete. */
export default function SaveChart({ check, onSave, buttonClass, children = 'Save this chart' }) {
  const [name, setName] = useState(null) // null until the button is pressed
  function save() {
    if (name.trim() && onSave(name.trim())) setName(null)
  }
  if (name === null) return <button type="button" onClick={() => check() && setName('')} className={buttonClass}>{children}</button>
  return (
    <span className="flex items-center gap-2" onInput={event => event.stopPropagation()}>
      <input autoFocus type="text" value={name} maxLength={80} aria-label="Name for the chart" placeholder="Name for the chart" onChange={event => setName(event.target.value)}
        onKeyDown={event => {
          if (event.key !== 'Enter' && event.key !== 'Escape') return
          event.preventDefault() // not the whole form
          if (event.key === 'Escape') return setName(null)
          save()
        }}
        className="w-40 bg-[#091321] border border-white/15 rounded px-2 py-1 text-[11px] text-slate-200"/>
      <button type="button" disabled={!name.trim()} onClick={save} className={buttonClass}>Save</button>
      <button type="button" onClick={() => setName(null)} className={buttonClass}>Cancel</button>
    </span>
  )
}

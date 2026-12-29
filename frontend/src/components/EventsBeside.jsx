import { useEffect, useRef } from 'react'
import { GROUP_ROWS, eventDate, eventPlace, eventsOf } from '../utils/history'
import BesideWindow, { PICTURE } from './BesideWindow'

/** Moments of history in the small window: `onPick(id)` shows the chart on the wheel, and `shown` is the id of the one that is there. `group` is the kind of events in the list. */
export default function EventsBeside({ group, onGroupChange, shown, disabled, onPick, onHide }) {
  const list = useRef(null)
  // The one on the wheel is in sight, also when it was chosen elsewhere.
  useEffect(() => {
    const row = list.current.querySelector('[aria-current]')
    if (!row) return
    const [top, end] = [row.offsetTop, row.offsetTop + row.offsetHeight]
    if (top < list.current.scrollTop || end > list.current.scrollTop + list.current.clientHeight) list.current.scrollTop = top - list.current.clientHeight / 2
  }, [shown, group])
  return (
    <BesideWindow title="Events" more="Open the page of events" href="/events" onHide={onHide}>
      <select value={group} onChange={event => onGroupChange(event.target.value)} aria-label="Kind of event" className="w-full bg-[#091321] border border-white/15 rounded px-2 py-2 text-xs text-slate-200">
        {GROUP_ROWS.flat().map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select>
      <ul ref={list} className={'mt-2 h-80 overflow-y-auto ' + PICTURE}>
        {eventsOf(group).map(event => (
          <li key={event.id}>
            <button type="button" disabled={disabled} aria-current={event.id === shown || undefined} onClick={() => onPick(event.id)}
              className={'w-full px-2 py-1.5 rounded text-start hover:bg-white/10 disabled:opacity-60 ' + (event.id === shown ? 'bg-white/10' : '')}>
              <span className="block text-[12px] text-slate-100">{event.title}</span>
              <span className="block text-[10px] text-slate-400 truncate">{eventDate(event)} · {eventPlace(event)}</span>
            </button>
          </li>
        ))}
      </ul>
    </BesideWindow>
  )
}

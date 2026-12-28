import { useState } from 'react'
import { usePeople } from '../hooks/usePeople'
import { loadCharts } from '../utils/people'
import BesideWindow, { PICTURE } from './BesideWindow'
import { knownItems, ownItem } from './PersonSearch'

const ROW = 'w-full px-2 py-1.5 rounded text-start hover:bg-white/10 disabled:opacity-60 '

/** Known people and the saved charts in the small window: `onPick(id)` shows the chart on the wheel, and `shown` is the id of the one that is there. */
export default function PeopleBeside({ shown, disabled, onPick, onHide }) {
  const [text, setText] = useState('')
  const query = text.trim()
  const { people, more, status, loadMore } = usePeople(query, '', false)
  const own = loadCharts().filter(chart => chart.name.toLowerCase().includes(query.toLowerCase())).map(ownItem)
  const items = [...own, ...people.flatMap(knownItems)]
  return (
    <BesideWindow title="People" more="Open the page of people" href="/people" onHide={onHide}>
      <input type="search" value={text} autoComplete="off" spellCheck="false" aria-label="Name" placeholder="Type a name, in English or Russian" onChange={event => setText(event.target.value)}
        className="w-full bg-[#091321] border border-white/15 rounded px-2 py-2 text-xs text-slate-200"/>
      <ul aria-busy={status === 'loading'} className={'mt-2 h-80 overflow-y-auto ' + PICTURE}>
        {items.map(({ id, name, about }) => (
          <li key={id}>
            <button type="button" disabled={disabled} aria-current={id === shown || undefined} onClick={() => onPick(id)} className={ROW + (id === shown ? 'bg-white/10' : '')}>
              <span className="block text-[12px] text-slate-100">{name}</span>
              <span className="block text-[10px] text-slate-400 truncate">{about}</span>
            </button>
          </li>
        ))}
        {more && <li><button type="button" disabled={status === 'loading'} onClick={loadMore} className="px-2 py-2 text-[11px] text-slate-300 underline underline-offset-2 hover:text-slate-100 disabled:opacity-40">Show more</button></li>}
        <li role="status" className="px-2 py-1 text-[11px] text-slate-400">
          {status === 'failed' ? 'The list is not available right now. Try again a little later.' : items.length ? '' : status === 'loading' ? 'Searching…' : 'Nobody with a known day of birth found.'}
        </li>
      </ul>
    </BesideWindow>
  )
}

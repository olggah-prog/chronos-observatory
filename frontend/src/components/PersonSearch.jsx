import { useEffect, useId, useRef, useState } from 'react'
import { clockOf, dateName, localOf } from '../utils/calendar'
import { knownDate, lifeYears, loadCharts } from '../utils/people'
import { language, t } from '../i18n'

const API_BASE = import.meta.env.VITE_API_URL || ''
const SEARCH_DELAY_MS = 200

/** A saved chart in a list: { id, name, about }. */
export const ownItem = ({ id, name, datetime, timeUnknown }) =>
  ({ id, name, about: t`My chart · ${dateName(localOf(datetime))}${timeUnknown ? '' : `, ${clockOf(localOf(datetime))}`}` })

/** The charts of a known person. Only a whole date has a chart. Where nobody knows the date, each proposed one has its own. */
export const knownItems = ({ id, name, matched_name, precision, proposed, description, ...person }) =>
  proposed.length ? proposed.map(date => ({ id: date.id, name, about: t`Proposed date ${knownDate(date.birth)} · ${date.by}` }))
    : precision === 'day' ? [{ id, name: matched_name ? `${matched_name} · ${name}` : name, about: [lifeYears(person), description].filter(Boolean).join(' · ') }] : []

/**
 * Finds a saved chart or a known person for one row of the form. Before anything is typed it offers the saved charts.
 * `name` is whose chart the row has now, if it is known; `onPick(id)` is called with the choice.
 */
export default function PersonSearch({ label, name, onPick, className }) {
  const [text, setText] = useState(null) // null while nothing is being typed: then the name is shown
  const [open, setOpen] = useState(false)
  const [found, setFound] = useState({ query: '', items: [], status: 'done' })
  const [active, setActive] = useState(0)
  const input = useRef(null)
  const listId = useId()
  const query = (text ?? '').trim()

  useEffect(() => {
    if (query.length < 2) return
    const controller = new AbortController()
    const timer = setTimeout(async () => {
      try {
        const params = new URLSearchParams({ q: query, start: 0, lang: language, with_time: false })
        const response = await fetch(`${API_BASE}/api/people?${params}`, { signal: controller.signal })
        if (!response.ok) throw new Error('Search failed')
        const { people } = await response.json()
        setFound({ query, items: people.flatMap(knownItems), status: 'done' })
      } catch {
        if (!controller.signal.aborted) setFound({ query, items: [], status: 'failed' })
      }
    }, SEARCH_DELAY_MS)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [query])

  const own = open ? loadCharts().filter(chart => chart.name.toLowerCase().includes(query.toLowerCase())).map(ownItem) : []
  const current = query.length < 2 || found.query === query
  const items = [...own, ...(query.length >= 2 && current ? found.items : [])]
  const message = query.length < 2 ? (items.length ? '' : 'Type a name, in English or Russian')
    : !current ? (items.length ? '' : 'Searching…')
      : found.status === 'failed' ? 'The list of people is not available right now.'
        : items.length ? '' : 'Nobody with a known day of birth found.'
  const index = Math.min(active, items.length - 1)

  function close() {
    setOpen(false)
    setText(null)
  }

  function pick(item) {
    close()
    onPick(item.id)
  }

  function handleKeyDown(event) {
    if (event.key === 'Enter') {
      event.preventDefault() // not the whole form
      if (open && items[index]) pick(items[index])
    } else if (event.key === 'Escape') {
      if (open) event.preventDefault() // it closes only the list, not the form
      close()
    } else if (items.length && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
      event.preventDefault()
      setActive((index + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length)
    }
  }

  return (
    <div className="relative">
      <input ref={input} type="text" value={text ?? name ?? ''} autoComplete="off" spellCheck="false" placeholder="Name"
        role="combobox" aria-label={label} aria-autocomplete="list" aria-expanded={open} aria-controls={listId}
        aria-activedescendant={open && items[index] ? `${listId}-${index}` : undefined}
        onChange={event => { setText(event.target.value); setActive(0); setOpen(true) }} onKeyDown={handleKeyDown}
        onFocus={event => { setOpen(true); setActive(0); event.target.select() }} onClick={() => setOpen(true)} onBlur={close} className={className}/>
      {open && (
        <div className="absolute z-20 start-0 end-0 lg:start-auto lg:w-72 mt-1 max-h-72 overflow-auto rounded border border-white/15 bg-[#0b1726] shadow-xl"
          onMouseDown={event => event.preventDefault()}>
          <ul id={listId} role="listbox" aria-label="People">
            {items.map((item, i) => (
              <li key={item.id} id={`${listId}-${i}`} role="option" aria-selected={i === index} onMouseEnter={() => setActive(i)} onClick={() => pick(item)}
                className={'px-3 py-2 cursor-pointer ' + (i === index ? 'bg-white/10' : '')}>
                <div className="text-xs text-slate-100">{item.name}</div>
                <div className="text-[10px] text-slate-400">{item.about}</div>
              </li>
            ))}
          </ul>
          {message && <div role="status" className="px-3 py-2 text-[11px] text-slate-400">{message}</div>}
        </div>
      )}
    </div>
  )
}

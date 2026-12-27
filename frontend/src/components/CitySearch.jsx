import { useEffect, useId, useRef, useState } from 'react'
import { language } from '../i18n'

const API_BASE = import.meta.env.VITE_API_URL || ''
const SEARCH_DELAY_MS = 200

export function cityLabel(city) {
  const parts = [city.name, city.region, city.country].filter(Boolean)
  return parts.filter((part, i) => part !== parts[i - 1]).join(', ')
}

export default function CitySearch({ city, onSelect, className }) {
  const [text, setText] = useState(city ? cityLabel(city) : '')
  const [results, setResults] = useState([])
  const [status, setStatus] = useState('idle') // idle | loading | done | failed
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const inputRef = useRef(null)
  const listId = useId()

  const query = text.trim()
  const searching = !city && query.length >= 2

  useEffect(() => {
    if (city) setText(cityLabel(city))
  }, [city])

  // Keeps the form from being submitted with text that is not a chosen city.
  useEffect(() => {
    inputRef.current.setCustomValidity(city || !query ? '' : 'Choose a city from the list.')
  }, [city, query])

  useEffect(() => {
    if (!searching) {
      setResults([])
      setStatus('idle')
      return
    }
    const controller = new AbortController()
    setStatus('loading')
    const timer = setTimeout(async () => {
      try {
        const response = await fetch(API_BASE + '/api/cities?' + new URLSearchParams({ q: query, lang: language }), { signal: controller.signal })
        if (!response.ok) throw new Error('Search failed')
        const payload = await response.json()
        setResults(payload.cities)
        setActive(0)
        setStatus('done')
      } catch {
        if (controller.signal.aborted) return
        setResults([])
        setStatus('failed')
      }
    }, SEARCH_DELAY_MS)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [query, searching])

  function choose(item) {
    setText(cityLabel(item))
    setOpen(false)
    onSelect(item)
  }

  function handleChange(value) {
    setText(value)
    setOpen(true)
    if (city) onSelect(null)
  }

  function handleKeyDown(event) {
    if (!open || !searching) return
    if (event.key === 'Escape') {
      event.preventDefault() // it closes only the list, not the form
      setOpen(false)
    } else if (event.key === 'Enter') {
      event.preventDefault()
      if (status === 'done' && results[active]) choose(results[active])
    } else if (results.length && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
      event.preventDefault()
      const step = event.key === 'ArrowDown' ? 1 : -1
      setActive((active + step + results.length) % results.length)
    }
  }

  const showList = open && searching
  const message = status === 'failed'
    ? 'City search is not available right now. Try again or enter coordinates.'
    : status === 'done' && !results.length
      ? 'No city found. Check the spelling or enter coordinates.'
      : status === 'loading' && !results.length ? 'Searching…' : ''

  return (
    <div className="relative">
      <input ref={inputRef} required type="text" value={text} autoComplete="off" spellCheck="false"
        role="combobox" aria-label="City" aria-autocomplete="list" aria-expanded={showList} aria-controls={listId}
        aria-activedescendant={showList && results[active] ? `${listId}-${active}` : undefined}
        placeholder="Type a city name"
        onChange={e=>handleChange(e.target.value)} onKeyDown={handleKeyDown}
        onFocus={()=>setOpen(true)} onBlur={()=>setOpen(false)} className={className}/>
      {showList && (
        <div className="absolute z-20 left-0 right-0 mt-1 max-h-72 overflow-auto rounded border border-white/15 bg-[#0b1726] shadow-xl"
          onMouseDown={e=>e.preventDefault()}>
          <ul id={listId} role="listbox" aria-label="Cities">
            {results.map((item, i) => (
              <li key={item.id} id={`${listId}-${i}`} role="option" aria-selected={i === active}
                onMouseEnter={()=>setActive(i)} onClick={()=>choose(item)}
                className={'px-3 py-2 cursor-pointer '+(i === active ? 'bg-white/10' : '')}>
                <div className="text-xs text-slate-100">{item.matched_name ? `${item.matched_name} · ${item.name}` : item.name}</div>
                <div className="text-[10px] text-slate-400">{[item.region, item.country].filter(Boolean).join(', ')}</div>
              </li>
            ))}
          </ul>
          {message && <div role="status" className="px-3 py-2 text-[11px] text-slate-400">{message}</div>}
        </div>
      )}
    </div>
  )
}

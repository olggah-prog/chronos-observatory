import { useEffect, useId, useRef, useState } from 'react'
import { language } from '../i18n'

const API_BASE = import.meta.env.VITE_API_URL || ''
const SEARCH_DELAY_MS = 200

export function cityLabel(city) {
  const parts = [city.name, city.region, city.country].filter(Boolean)
  return parts.filter((part, i) => part !== parts[i - 1]).join(', ')
}

/**
 * Finds a city by its name. A click empties the field for a new name; the chosen city stays until another one is picked,
 * and its name comes back when the field is left without a choice.
 */
export default function CitySearch({ city, onSelect, className }) {
  const [typed, setTyped] = useState(null) // null while nothing is being typed: then the city is shown
  const [results, setResults] = useState([])
  const [status, setStatus] = useState('idle') // idle | loading | done | failed
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const inputRef = useRef(null)
  const listId = useId()

  const query = (typed ?? '').trim()
  const searching = query.length >= 2

  useEffect(() => {
    if (city) setTyped(null)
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

  function startTyping() {
    setOpen(true)
    setTyped(typed ?? '')
  }

  // Without a chosen city the typed text stays, so that it can be corrected.
  function stopTyping() {
    setOpen(false)
    if (city) setTyped(null)
  }

  function choose(item) {
    setOpen(false)
    setTyped(null)
    onSelect(item)
  }

  function handleChange(value) {
    setTyped(value)
    setOpen(true)
  }

  function handleKeyDown(event) {
    if (city && typed !== null && !searching && (event.key === 'Escape' || event.key === 'Enter')) {
      event.preventDefault() // it only brings the city back
      stopTyping()
      return
    }
    if (!open || !searching) return
    if (event.key === 'Escape') {
      event.preventDefault() // it closes only the list, not the form
      stopTyping()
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
      <input ref={inputRef} required={!city} type="text" value={typed ?? (city ? cityLabel(city) : '')} autoComplete="off" spellCheck="false"
        role="combobox" aria-label="City" aria-autocomplete="list" aria-expanded={showList} aria-controls={listId}
        aria-activedescendant={showList && results[active] ? `${listId}-${active}` : undefined}
        placeholder="Type a city name"
        onChange={e=>handleChange(e.target.value)} onKeyDown={handleKeyDown}
        onFocus={startTyping} onClick={startTyping} onBlur={stopTyping} className={className}/>
      {showList && (
        <div className="absolute z-20 start-0 end-0 mt-1 max-h-72 overflow-auto rounded border border-white/15 bg-[#0b1726] shadow-xl"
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

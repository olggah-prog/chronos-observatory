import { useEffect, useRef, useState } from 'react'
import { language } from '../i18n'

const API_BASE = import.meta.env.VITE_API_URL || ''
const SEARCH_DELAY_MS = 200

/** The list of the server for this search; `loadMore()` adds the next part to it. */
export function usePeople(query, field, withTime) {
  const [state, setState] = useState({ people: [], more: false, status: 'loading' })
  const request = useRef(null)

  async function load(start) {
    request.current?.abort()
    const { signal } = request.current = new AbortController()
    setState(before => ({ ...before, status: 'loading' }))
    try {
      const params = new URLSearchParams({ q: query, start, lang: language, with_time: withTime, ...(field && { field }) })
      const response = await fetch(`${API_BASE}/api/people?${params}`, { signal })
      if (!response.ok) throw new Error('Search failed')
      const { people, more } = await response.json()
      setState(before => ({ people: start ? [...before.people, ...people] : people, more, status: 'done' }))
    } catch {
      if (!signal.aborted) setState(before => ({ ...before, status: 'failed' }))
    }
  }

  useEffect(() => {
    const timer = setTimeout(() => load(0), query ? SEARCH_DELAY_MS : 0)
    return () => {
      clearTimeout(timer)
      request.current?.abort()
    }
  }, [query, field, withTime])

  return { ...state, loadMore: () => load(state.people.length) }
}

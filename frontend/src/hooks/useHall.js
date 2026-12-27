import { useEffect, useRef, useState } from 'react'
import { INSTRUMENTS } from '../utils/ancientSkies'

const HALL = '/ancient-skies'
const HOME = '/cosmogram'

export const hallAddress = id => HALL + (id ? '/' + id : '') + window.location.search

function whereNow() {
  const [, room, id] = window.location.pathname.split('/')
  if ('/' + room !== HALL) return { isOpen: false, id: null }
  return { isOpen: true, id: INSTRUMENTS.some(item => item.id === id) ? id : null }
}

/**
 * The hall of ancient skies and its instruments have addresses of their own, but stand over the cosmogram, which stays as it is.
 * So the browser's Back leads from an instrument to the hall and from there to the same chart. `id` is the open instrument, or null.
 */
export function useHall() {
  const [place, setPlace] = useState(whereNow)
  const going = useRef(false) // on the way back, until the browser has arrived

  useEffect(() => {
    const arrive = () => {
      going.current = false
      setPlace(whereNow())
    }
    window.addEventListener('popstate', arrive)
    return () => window.removeEventListener('popstate', arrive)
  }, [])

  // How many of the pages before this one in the history belong to the way here.
  const depth = () => window.history.state?.hallDepth || 0

  function go(address) {
    window.history.pushState({ hallDepth: depth() + 1 }, '', address)
    setPlace(whereNow())
  }

  function goBack(steps, address) {
    if (going.current) return
    if (depth() >= steps) {
      going.current = true
      window.history.go(-steps)
    } else {
      window.history.replaceState(null, '', address)
      setPlace(whereNow())
    }
  }

  return {
    ...place,
    enter: () => go(hallAddress()),
    open: id => go(hallAddress(id)),
    /** From an instrument back to the hall. */
    close: () => { if (whereNow().id) goBack(1, hallAddress()) },
    /** From the hall or an instrument to the cosmogram. */
    leave: () => { if (whereNow().isOpen) goBack(whereNow().id ? 2 : 1, HOME + window.location.search) },
  }
}

/** For a link that opens something on this page; with a key held down the browser opens a new tab as usual. */
export const openHere = open => event => {
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
  event.preventDefault()
  open()
}

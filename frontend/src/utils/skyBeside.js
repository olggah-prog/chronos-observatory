import { useEffect, useState } from 'react'

const KEY = 'chronos.skyBeside'
const BESIDE = '(min-width: 1280px)' // where the page has a column beside the wheel (xl)

function loadChoice() {
  try {
    return localStorage.getItem(KEY) === 'on'
  } catch {
    return false
  }
}

/** Whether the small sky stands beside the wheel: { fits, shown, setShown }. The choice is kept in this browser. */
export function useSkyBeside() {
  const [fits, setFits] = useState(() => window.matchMedia(BESIDE).matches)
  const [shown, setShown] = useState(loadChoice)

  useEffect(() => {
    const query = window.matchMedia(BESIDE)
    const change = () => setFits(query.matches)
    query.addEventListener('change', change)
    return () => query.removeEventListener('change', change)
  }, [])

  return {
    fits, shown: fits && shown,
    setShown: value => {
      setShown(value)
      try {
        localStorage.setItem(KEY, value ? 'on' : 'off')
      } catch { /* then it is only for this visit */ }
    },
  }
}

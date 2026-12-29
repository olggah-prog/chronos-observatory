import { useState } from 'react'

const KEY = 'synchro.panes'
const ALONE = { top: 'wheel', bottom: null }

function load() {
  try {
    const { top, bottom } = JSON.parse(localStorage.getItem(KEY))
    return typeof top === 'string' ? { top, bottom: typeof bottom === 'string' ? bottom : null } : ALONE
  } catch {
    return ALONE
  }
}

/**
 * What a phone's screen shows: one view, or two in its halves. `can(id)` says whether a view exists for this chart; the choice of one
 * that does not is kept for later, and meanwhile the wheel or nothing stands in its place. It is kept in this browser.
 */
export function usePanes(can) {
  const [chosen, setChosen] = useState(load)
  const top = can(chosen.top) ? chosen.top : 'wheel'
  const bottom = chosen.bottom && chosen.bottom !== top && can(chosen.bottom) ? chosen.bottom : null

  function set(next) {
    setChosen(next)
    try {
      localStorage.setItem(KEY, JSON.stringify(next))
    } catch { /* then it is only for this visit */ }
  }

  const whereIs = id => id === top ? bottom ? 'top' : 'whole' : id === bottom ? 'bottom' : null

  // A view stands in one place only, so the one that was there goes to the other half.
  function put(id, where) {
    if (where === 'whole') return set({ top: id, bottom: null })
    if (where === 'top') return set({ top: id, bottom: bottom === id ? top : bottom ?? (top === id ? null : top) })
    const other = top === id ? bottom ?? (id === 'wheel' ? null : 'wheel') : top
    set(other ? { top: other, bottom: id } : ALONE)
  }

  function close(id) {
    if (id === bottom) set({ top, bottom: null })
    else if (id === top) set({ top: bottom ?? 'wheel', bottom: null })
  }

  return { top, bottom, whereIs, put, close, swap: () => { if (bottom) set({ top: bottom, bottom: top }) } }
}

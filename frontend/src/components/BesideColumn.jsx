import { useRef } from 'react'
import { useTopOf } from '../hooks/useTopOf'

const [GAP, FOOT] = [20, 12] // pixels, between the windows and under them
const LEAST = 320 // on a low screen the small sky goes below the edge rather than that nothing can be made out

/** The column beside the wheel. The window of the upper row gets the height that is left on the screen above the small sky, which is `skyHeight` pixels, or 0 without it.
 *  A `plain` one leaves no trace in the layout: on a phone the windows stand in panes. */
export default function BesideColumn({ plain, ...column }) {
  return plain ? column.children : <Column {...column}/>
}

function Column({ skyHeight, style, children }) {
  const column = useRef(null)
  const top = useTopOf(column)
  const taken = top + FOOT + (skyHeight && skyHeight + GAP)
  return <aside ref={column} style={{ ...style, '--beside-room': `max(${LEAST}px, calc(100svh - ${taken}px))` }} className="flex flex-col gap-5">{children}</aside>
}

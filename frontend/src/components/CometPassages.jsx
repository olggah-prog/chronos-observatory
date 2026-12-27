import { useEffect, useRef, useState } from 'react'
import { cometColor, shortDate } from '../utils/comets'
import CometGlyph from './CometGlyph'
import EventJump from './EventJump'

/**
 * The passages of bright comets by the Sun nearest in time to `instant`, where the chart stands. `load(signal)` gets the catalogue;
 * `onPick(id, perihelion)` is called with the chosen one, `onJump(direction)` goes to the previous or the next. `searching` is on while that one is looked for.
 */
export default function CometPassages({ instant, brightness, disabled, searching, load, onPick, onJump }) {
  const [state, setState] = useState({ comets: null, failed: false })
  const root = useRef(null)
  const latestLoad = useRef(load)
  latestLoad.current = load

  useEffect(() => {
    const request = new AbortController()
    latestLoad.current(request.signal)
      .then(comets => { if (!request.signal.aborted) setState({ comets, failed: false }) })
      .catch(() => { if (!request.signal.aborted) setState({ comets: null, failed: true }) })
    return () => request.abort()
  }, [])

  const passages = (state.comets || []).flatMap(comet => comet.passages.filter(passage => passage.bright).map(passage => ({ comet, passage, at: Date.parse(passage.perihelion_utc) }))).sort((a, b) => a.at - b.at)
  // The nearest one stands in the middle of the list, also after a jump.
  const nearest = passages.reduce((best, item) => !best || Math.abs(item.at - instant) < Math.abs(best.at - instant) ? item : best, null)
  const nearestKey = nearest && nearest.comet.id + nearest.at
  useEffect(() => {
    const list = root.current.querySelector('[data-list]')
    const row = root.current.querySelector('[data-nearest]')
    if (row) list.scrollTop = row.offsetTop - list.clientHeight / 2
  }, [nearestKey])
  useEffect(() => {
    root.current.parentElement.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [state])

  return (
    <div ref={root}>
      <EventJump wide label="Nearest to the Sun" what="passage of a comet by the Sun" disabled={disabled || searching} onJump={onJump}/>
      <div data-list aria-live="polite" className="relative h-64 overflow-y-auto border-t border-white/10 pt-1">
        {passages.map(({ comet, passage, at }) => {
          const current = Math.abs(at - instant) < 60000
          return (
            <button key={comet.id + passage.perihelion_utc} type="button" disabled={disabled} data-nearest={comet === nearest.comet && at === nearest.at ? true : undefined}
              aria-current={current || undefined} onClick={() => onPick(comet.id, passage.perihelion_utc)}
              className={'w-full h-8 px-1.5 flex items-center gap-2 rounded text-left text-[11px] whitespace-nowrap hover:bg-white/10 ' + (current ? 'bg-white/10 text-white' : 'text-slate-300')}>
              <CometGlyph size={18} color={cometColor(brightness)}/>
              <span className="w-24 text-right tabular-nums text-slate-400">{shortDate(passage.perihelion_utc)}</span>
              <span className="ml-1 truncate">{comet.name}</span>
            </button>
          )
        })}
        {state.failed && <p className="p-1.5 text-[11px] text-red-300">Could not load the comets. Open the list again.</p>}
      </div>
    </div>
  )
}

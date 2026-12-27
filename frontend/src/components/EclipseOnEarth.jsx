import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react'
import { neutralPart } from '../utils/brightness'
import { clockError, clockOf, dateName } from '../utils/calendar'
import { eclipseName } from '../utils/eclipse'
import { darkPath, seenFrom, seenFromEarth } from '../utils/eclipseEarth'
import { localTime } from '../utils/time'

// The outlines of the land are large, so they are loaded only when there is an eclipse.
const EclipseGlobe = lazy(() => import('./EclipseGlobe'))

const SMALL = 220
const SETTLE = 600 // ms: the wheel comes to rest first

const ON_PATH = { total: 'The total eclipse is', annular: 'The ring is', hybrid: 'The total eclipse, or in some places a ring, is' }

const percent = part => part >= 0.9995 ? '100%' : part >= 0.995 ? 'over 99%' : part < 0.01 ? 'under 1%' : `${Math.round(part * 100)}%`

function seenText(map, place, clock) {
  if (!place) return ''
  const name = place.name.split(',')[0]
  const seen = seenFrom(map, place.latitude, place.longitude)
  if (map.body === 'Moon') {
    if (seen.seen === 'none') return `${name}: not seen, the Moon is below the horizon`
    return `${name}: ${seen.seen === 'all' ? 'all of the eclipse is seen' : 'a part of the eclipse is seen, as the Moon rises or sets'}`
  }
  if (seen.hidden < 0.0005) return `${name}: not seen`
  return `${name}: ${percent(seen.hidden)} of the Sun is hidden at ${clockOf(localTime(seen.instant, clock))}`
}

function windowSize() {
  return Math.floor(Math.max(220, Math.min(620, window.innerWidth - 48, window.innerHeight - 230)))
}

function GlobeWindow({ title, when, seen, map, clock, brightness, onClose, children }) {
  const dialog = useRef(null)
  const [size, setSize] = useState(windowSize)

  useEffect(() => {
    dialog.current.showModal()
    const resize = () => setSize(windowSize())
    window.addEventListener('resize', resize)
    return () => window.removeEventListener('resize', resize)
  }, [])

  const degrees = map ? Math.round(clockError(localTime(Date.parse(map.greatest_utc), clock)) * 15) : 0
  return (
    <dialog ref={dialog} aria-label={`${title} on the globe`} onClose={onClose} onClick={event => { if (event.target === dialog.current) dialog.current.close() }}
      style={neutralPart(brightness)} className="m-auto p-0 max-w-none max-h-none rounded border border-white/15 bg-[#050b14] text-slate-100 backdrop:bg-black/70">
      <div className="p-4" style={{ width: size + 32 }}>
        <div className="flex items-start justify-between gap-4 mb-3">
          <div>
            <h2 className="text-[13px] tracking-[0.12em] uppercase">{title}</h2>
            <p className="mt-0.5 text-[11px] text-slate-400">{when}</p>
          </div>
          <button type="button" onClick={() => dialog.current.close()} aria-label="Close" className="-m-2 p-2 text-slate-400 hover:text-slate-100">
            <svg viewBox="0 0 12 12" aria-hidden="true" className="w-3.5 h-3.5"><path d="M1 1l10 10M11 1L1 11" stroke="currentColor" strokeWidth="1.3"/></svg>
          </button>
        </div>
        {children(size)}
        <div className="mt-3 text-center text-[11px] leading-relaxed text-slate-400">
          {seen && <p className="text-[12px] text-slate-100">{seen}</p>}
          {map && <p style={{ textWrap: 'balance' }}>{map.body === 'Sun'
            ? `The numbers are how much of the Sun is hidden. ${ON_PATH[map.type] ? `${ON_PATH[map.type]} seen only from the dark band. ` : ''}Drag to turn.`
            : 'Dark red: all of the eclipse is seen. Light red: the Moon rises or sets during it. Drag to turn.'}</p>}
          {degrees >= 1 && <p>So long ago the turning of the Earth is not known exactly: all of it may lie about {degrees}° farther east or west.</p>}
        </div>
      </div>
    </dialog>
  )
}

/**
 * A small globe with the part of the Earth from which the eclipse of the chart is seen; a click opens a large one.
 * `eclipse` is the one in the chart, `instant` the moment of the chart, and `place` where it is, or null.
 * `load(greatest_utc, signal)` gets the places of the Sun and Moon during the eclipse. Give a `key` for each eclipse.
 */
export default function EclipseOnEarth({ eclipse, instant, clock, place, brightness, load, open, onOpenChange }) {
  const [drawn, setDrawn] = useState(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    const request = new AbortController()
    setFailed(false)
    const timer = setTimeout(async () => {
      try {
        const map = await load(eclipse.greatest_utc, request.signal)
        const layers = await seenFromEarth(map)
        if (!request.signal.aborted) setDrawn({ map, layers, path: darkPath(map) })
      } catch {
        if (!request.signal.aborted) setFailed(true)
      }
    }, SETTLE)
    return () => {
      clearTimeout(timer)
      request.abort()
    }
  }, [eclipse.greatest_utc])

  // The next eclipse does not open by itself.
  useEffect(() => () => onOpenChange(false), [])

  const title = eclipseName(eclipse)
  const local = localTime(Date.parse(eclipse.greatest_utc), clock)
  const map = drawn?.map
  const seen = useMemo(() => map ? seenText(map, place, clock) : '', [map, place?.name, place?.latitude, place?.longitude, clock])

  const globe = (size, detailed) => {
    const waiting = <div style={{ width: size, height: size }} className="mx-auto flex items-center justify-center rounded-full border border-white/10 text-[11px] text-slate-500">{failed ? 'Could not load the globe' : 'Calculating…'}</div>
    return drawn
      ? <Suspense fallback={waiting}><EclipseGlobe {...drawn} place={place} instant={instant} size={size} detailed={detailed} label={`${title} on the globe. ${seen}`}/></Suspense>
      : waiting
  }

  return (
    <section className="border border-white/10 rounded p-4 bg-white/[0.025]">
      <div className="text-[9px] tracking-[0.25em] text-slate-500 uppercase mb-3">{title} · where it is seen</div>
      <button type="button" onClick={() => onOpenChange(true)} title="Open the large globe" className="block mx-auto rounded-full hover:brightness-110">
        {globe(SMALL, false)}
      </button>
      {seen && <p className="mt-3 text-center text-[11px] leading-relaxed text-slate-300">{seen}</p>}
      <div className="text-center"><button type="button" onClick={() => onOpenChange(true)} className="mt-1 py-1 text-[11px] text-slate-400 underline underline-offset-2 hover:text-slate-100">Open the large globe</button></div>
      {open && <GlobeWindow title={title} when={`${dateName(local)} · greatest at ${clockOf(local)}`} seen={seen} map={map} clock={clock} brightness={brightness} onClose={() => onOpenChange(false)}>
        {size => globe(size, true)}
      </GlobeWindow>}
    </section>
  )
}

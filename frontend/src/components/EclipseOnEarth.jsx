import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react'
import { neutralPart } from '../utils/brightness'
import { clockError, clockOf, dateName } from '../utils/calendar'
import { eclipseName } from '../utils/eclipse'
import { darkPath, instantAt, partAt, seenFrom, seenFromEarth } from '../utils/eclipseEarth'
import { localTime } from '../utils/time'

// The outlines of the land are large, so they are loaded only when there is an eclipse.
const EclipseGlobe = lazy(() => import('./EclipseGlobe'))

const SMALL = 220
const PLAY_TIME = 14000 // ms for the whole eclipse
const SETTLE = 600 // ms: the wheel comes to rest first

const ON_PATH = { total: 'a total eclipse', annular: 'a ring', hybrid: 'a total eclipse, or in some places a ring' }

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
  return Math.floor(Math.max(220, Math.min(620, window.innerWidth - 48, window.innerHeight - 275)))
}

// The moment shown on the large globe. It starts where the chart is and does not move the chart.
function useMoment(map, instant) {
  const [part, setPart] = useState(null)
  const [playing, setPlaying] = useState(false)
  const shown = part ?? (map ? partAt(map, instant) : 0)
  const latest = useRef(shown)
  latest.current = shown

  useEffect(() => {
    if (!playing) return
    let frame
    let before = performance.now()
    const step = now => {
      const next = Math.min(1, latest.current + (now - before) / PLAY_TIME)
      before = now
      setPart(next)
      if (next < 1) frame = requestAnimationFrame(step)
      else setPlaying(false)
    }
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [playing])

  return {
    part: shown, playing,
    move: next => { setPlaying(false); setPart(next) },
    toggle: () => {
      if (!playing && latest.current >= 1) setPart(0)
      setPlaying(!playing)
    },
  }
}

function MomentBar({ map, clock, moment }) {
  const { part, playing, move, toggle } = moment
  const time = map ? clockOf(localTime(instantAt(map, part), clock)) : ''
  return (
    <div className="mt-3 mx-auto max-w-[420px] flex items-center gap-3">
      <button type="button" disabled={!map} onClick={toggle} aria-label={playing ? 'Stop' : 'Play the eclipse'} className="w-9 h-9 shrink-0 flex items-center justify-center rounded-full border border-slate-500/60 text-slate-100 hover:bg-white/10 disabled:opacity-40">
        <svg viewBox="0 0 12 12" aria-hidden="true" className="w-3 h-3" fill="currentColor"><path d={playing ? 'M2 1h3v10H2zM7 1h3v10H7z' : 'M2.5 0.5l9 5.5-9 5.5z'}/></svg>
      </button>
      <input type="range" min="0" max="1" step="0.001" value={part} disabled={!map} onChange={event => move(Number(event.target.value))}
        aria-label="Moment of the eclipse" aria-valuetext={time} className="quiet-range" style={{ flex: 1, minWidth: 0 }}/>
      <span className="w-10 text-right text-[12px] tabular-nums text-slate-100">{time}</span>
    </div>
  )
}

function GlobeWindow({ title, when, seen, map, instant, clock, brightness, onClose, children }) {
  const dialog = useRef(null)
  const [size, setSize] = useState(windowSize)
  const moment = useMoment(map, instant)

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
        {children(size, map ? instantAt(map, moment.part) : instant)}
        <MomentBar map={map} clock={clock} moment={moment}/>
        <div className="mt-3 text-center text-[11px] leading-relaxed text-slate-400">
          {seen && <p className="text-[12px] text-slate-100">{seen}</p>}
          {map && <p style={{ textWrap: 'balance' }}>{map.body === 'Sun'
            ? `The lines show how much of the Sun is hidden at most. ${ON_PATH[map.type] ? `On the golden path there is ${ON_PATH[map.type]}. ` : ''}Drag the globe to turn it.`
            : 'The Moon shines on the red side. Within the bright line all of the eclipse is seen, and up to the faint one a part of it. Drag the globe to turn it.'}</p>}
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

  const globe = (size, detailed, moment) => {
    const waiting = <div style={{ width: size, height: size }} className="mx-auto flex items-center justify-center rounded-full border border-white/10 text-[11px] text-slate-500">{failed ? 'Could not load the globe' : 'Calculating…'}</div>
    return drawn
      ? <Suspense fallback={waiting}><EclipseGlobe {...drawn} place={place} instant={moment} size={size} detailed={detailed} label={`${title} on the globe. ${seen}`}/></Suspense>
      : waiting
  }

  return (
    <section className="border border-white/10 rounded p-4 bg-white/[0.025]">
      <div className="text-[9px] tracking-[0.25em] text-slate-500 uppercase mb-3">{title} · where it is seen</div>
      <button type="button" onClick={() => onOpenChange(true)} title="Open the large globe" className="block mx-auto rounded-full hover:brightness-110">
        {globe(SMALL, false, instant)}
      </button>
      {seen && <p className="mt-3 text-center text-[11px] leading-relaxed text-slate-300">{seen}</p>}
      <div className="text-center"><button type="button" onClick={() => onOpenChange(true)} className="mt-1 py-1 text-[11px] text-slate-400 underline underline-offset-2 hover:text-slate-100">Open the large globe</button></div>
      {open && <GlobeWindow title={title} when={`${dateName(local)} · greatest at ${clockOf(local)}`} seen={seen} map={map} instant={instant} clock={clock} brightness={brightness} onClose={() => onOpenChange(false)}>
        {(size, moment) => globe(size, true, moment)}
      </GlobeWindow>}
    </section>
  )
}

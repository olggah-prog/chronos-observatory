import { Suspense, lazy, useEffect, useMemo, useState } from 'react'
import { usePlay } from '../hooks/usePlay'
import { clockError, clockOf, dateName } from '../utils/calendar'
import { eclipseName } from '../utils/eclipse'
import { darkPath, instantAt, partAt, seenFrom, seenFromEarth } from '../utils/eclipseEarth'
import { localTime } from '../utils/time'
import PictureWindow from './PictureWindow'
import PlayBar from './PlayBar'
import { t } from '../i18n'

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
    if (seen.seen === 'none') return t`${name}: not seen, the Moon is below the horizon`
    return `${name}: ${seen.seen === 'all' ? 'all of the eclipse is seen' : 'a part of the eclipse is seen, as the Moon rises or sets'}`
  }
  if (seen.hidden < 0.0005) return t`${name}: not seen`
  return t`${name}: ${percent(seen.hidden)} of the Sun is hidden at ${clockOf(localTime(seen.instant, clock))}`
}

function GlobeWindow({ title, when, seen, map, instant, clock, brightness, onClose, children }) {
  // It starts where the chart is and does not move the chart.
  const play = usePlay(map ? partAt(map, instant) : 0, PLAY_TIME)
  const time = map ? clockOf(localTime(instantAt(map, play.part), clock)) : ''
  const degrees = map ? Math.round(clockError(localTime(Date.parse(map.greatest_utc), clock)) * 15) : 0
  return (
    <PictureWindow title={title} note={when} label={t`${title} on the globe`} room={275} brightness={brightness} onClose={onClose}>
      {size => <>
        {children(size, map ? instantAt(map, play.part) : instant)}
        <PlayBar play={play} disabled={!map} name="Play the eclipse" label="Moment of the eclipse" text={time}>
          <span className="w-10 text-end text-[12px] tabular-nums text-slate-100">{time}</span>
        </PlayBar>
        <div className="mt-3 text-center text-[11px] leading-relaxed text-slate-400">
          {seen && <p className="text-[12px] text-slate-100">{seen}</p>}
          {map && <p style={{ textWrap: 'balance' }}>{map.body === 'Sun'
            ? t`The lines show how much of the Sun is hidden at most. ${ON_PATH[map.type] ? t`On the golden path there is ${ON_PATH[map.type]}. ` : ''}Drag the globe to turn it.`
            : 'The Moon shines on the red side. Within the bright line all of the eclipse is seen, and up to the faint one a part of it. Drag the globe to turn it.'}</p>}
          {degrees >= 1 && <p>So long ago the turning of the Earth is not known exactly: all of it may lie about {degrees}° farther east or west.</p>}
        </div>
      </>}
    </PictureWindow>
  )
}

/**
 * A small globe with the part of the Earth from which the eclipse of the chart is seen; a click opens a large one.
 * `eclipse` is the one in the chart, `instant` the moment of the chart, and `place` where it is, or null.
 * `load(greatest_utc, signal)` gets the places of the Sun and Moon during the eclipse. Give a `key` for each eclipse.
 * With `bare` there is only the large one.
 */
export default function EclipseOnEarth({ eclipse, instant, clock, place, brightness, load, open, onOpenChange, bare, className = '' }) {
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
      ? <Suspense fallback={waiting}><EclipseGlobe {...drawn} place={place} instant={moment} size={size} detailed={detailed} label={t`${title} on the globe. ${seen}`}/></Suspense>
      : waiting
  }

  const large = open && <GlobeWindow title={title} when={t`${dateName(local)} · greatest at ${clockOf(local)}`} seen={seen} map={map} instant={instant} clock={clock} brightness={brightness} onClose={() => onOpenChange(false)}>
    {(size, moment) => globe(size, true, moment)}
  </GlobeWindow>
  if (bare) return large || null
  return (
    <section className={'border border-white/10 rounded p-4 bg-white/[0.025] ' + className}>
      <div className="text-[9px] tracking-[0.25em] text-slate-500 uppercase mb-3">{title} · where it is seen</div>
      <button type="button" onClick={() => onOpenChange(true)} title="Open the large globe" className="block mx-auto rounded-full hover:brightness-110">
        {globe(SMALL, false, instant)}
      </button>
      {seen && <p className="mt-3 text-center text-[11px] leading-relaxed text-slate-300">{seen}</p>}
      <div className="text-center"><button type="button" onClick={() => onOpenChange(true)} className="mt-1 py-1 text-[11px] text-slate-400 underline underline-offset-2 hover:text-slate-100">Open the large globe</button></div>
      {large}
    </section>
  )
}

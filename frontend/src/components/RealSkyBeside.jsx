import { useEffect, useRef, useState } from 'react'
import { localTime, instantOf } from '../utils/time'
import { onEcliptic } from '../utils/realSky'
import { housesInSky } from '../utils/skyHouses'
import { dragSky } from '../utils/skyLines'
import { useSkyPicture } from '../utils/skyPicture'

const HOUR = 3600000
const DAY = 24 * HOUR
const KEPT = 40 // days that stay loaded
const AT_ONCE = 2 // requests, while the timeline runs
const FOLLOWED = 3 * HOUR // of the chart in a second; when it runs faster, the sky would only whirl

// The days around the chart. Those that the chart has already left are not asked for.
function useDaysOf(load, instant, clock) {
  const days = useRef(new Map())
  const asked = useRef(new Set())
  const wanted = useRef(null)
  const [failed, setFailed] = useState(false)
  const [, setLoaded] = useState(0)
  const start = instantOf(Math.floor(localTime(instant, clock) / DAY) * DAY, clock)
  wanted.current = start

  function ask() {
    const from = wanted.current
    if (days.current.has(from) || asked.current.has(from) || asked.current.size >= AT_ONCE) return
    asked.current.add(from)
    load(from).then(day => {
      days.current.set(from, { ...day, start: from })
      if (days.current.size > KEPT) days.current.delete(days.current.keys().next().value)
      setFailed(false)
      setLoaded(count => count + 1)
      return true
    }, () => {
      if (wanted.current === from) setFailed(true)
      return wanted.current !== from
    }).then(goOn => {
      asked.current.delete(from)
      if (goOn) ask()
    })
  }
  useEffect(() => {
    setFailed(false)
    ask()
  }, [start])

  const dayOf = at => days.current.get(start)?.start <= at && at < start + 25 * HOUR ? days.current.get(start) : [...days.current.values()].find(day => day.start <= at && at < day.start + 25 * HOUR)
  return { dayOf, failed }
}

/**
 * A small sky beside the chart, which moves with it and stays in view down to the timeline; a click opens the window with the large one, and dragging turns it.
 * `instantOfWheel()` is where the wheel is on its way to `instant`, the moment of the chart. The others are as in RealSkyWindow.
 */
export default function RealSkyBeside({ instant, instantOfWheel, place, clock, zodiac, houseSystem, show, brightness, load, onOpen, onHide }) {
  const frame = useRef(null)
  const camera = useRef(null)
  const wheelBefore = useRef(null)
  const { dayOf, failed } = useDaysOf(load, instant, clock)
  const shownDay = useRef(null)

  const { painted, broken, picture } = useSkyPicture({
    frame, camera, place, controls: 14, small: true,
    scene: passed => {
      const wheel = instantOfWheel() ?? instant
      const speed = wheelBefore.current === null ? 0 : Math.abs(wheel - wheelBefore.current) / Math.max(1, passed) * 1000
      wheelBefore.current = wheel
      const at = speed > FOLLOWED ? instant : wheel
      const day = dayOf(at)
      if (day) shownDay.current = day
      const shift = zodiac === 'tropical' ? 0 : day?.ayanamsha
      return {
        instant: at, day, shift, show, brightness, houseSystem,
        housesOf: (sky, by) => housesInSky(houseSystem, place.latitude, sky.angles, by, (longitude, latitude) => onEcliptic(sky.ecliptic, longitude, latitude)),
      }
    },
  })

  const finger = useRef(null)
  const moved = useRef(0)
  const name = place.name.split(',')[0]
  const ready = painted && (dayOf(instant) || shownDay.current)
  return (
    <section className="sticky top-0 z-10 border border-white/10 rounded p-4 bg-[#0a121d]">
      <div className="flex items-start justify-between gap-3 mb-3 text-[9px] tracking-[0.25em] text-slate-500 uppercase">
        <span>Real sky · {name}</span>
        <button type="button" onClick={onHide} aria-label="Hide the small sky" title="Hide" className="-m-2 p-2 text-slate-400 hover:text-slate-100">
          <svg viewBox="0 0 12 12" aria-hidden="true" className="w-2.5 h-2.5"><path d="M1 1l10 10M11 1L1 11" stroke="currentColor" strokeWidth="1.3"/></svg>
        </button>
      </div>
      <button type="button" aria-label={`The sky above ${name}. Open the large sky`} title="Click to open the large sky, drag to look around"
        onPointerDown={event => {
          event.currentTarget.setPointerCapture(event.pointerId)
          moved.current = 0
          finger.current = { x: event.clientX, y: event.clientY }
        }}
        onPointerMove={event => {
          if (!finger.current || !camera.current || !picture.current.view) return
          const [dx, dy] = [event.clientX - finger.current.x, event.clientY - finger.current.y]
          moved.current += Math.hypot(dx, dy)
          finger.current = { x: event.clientX, y: event.clientY }
          if (moved.current <= 6) return
          camera.current.held = true
          dragSky(camera.current, picture.current.view, dx, dy)
        }}
        onLostPointerCapture={() => { finger.current = null }}
        onClick={event => { if (!event.detail || moved.current <= 6) onOpen() }}
        style={{ touchAction: 'pan-y', aspectRatio: '3 / 2' }} className="relative block w-full overflow-hidden rounded bg-[#03070d] select-none cursor-pointer">
        <span ref={frame} className="absolute inset-0"/>
        {(broken || failed || !ready) && <span className="absolute inset-0 flex items-center justify-center px-4 text-[11px] text-slate-300">
          {broken === 'browser' ? 'This browser cannot draw the sky' : broken || failed ? 'Could not load the sky' : 'Calculating…'}
        </span>}
      </button>
      <div className="text-center"><button type="button" onClick={onOpen} className="mt-2 py-1 text-[11px] text-slate-400 underline underline-offset-2 hover:text-slate-100">Open the large sky</button></div>
    </section>
  )
}

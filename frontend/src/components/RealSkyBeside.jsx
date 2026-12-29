import { useEffect, useLayoutEffect, useRef } from 'react'
import { useDaysOf } from '../hooks/useDaysOf'
import { onEcliptic } from '../utils/realSky'
import { housesInSky } from '../utils/skyHouses'
import { dragSky } from '../utils/skyLines'
import { useSkyPicture } from '../utils/skyPicture'
import BesideWindow from './BesideWindow'
import { usePane } from './Pane'
import SkyMark from './SkyMark'
import { t } from '../i18n'

const FOLLOWED = 3 * 3600000 // of the chart in a second; when it runs faster, the sky would only whirl

/**
 * A small sky beside the chart, which moves with it and stays in view down to the timeline; a click opens the window with the large one, and dragging turns it.
 * `pointed` are bodies and stars that it turns to: [{ name, at, chosen, said }], as in useSkyPicture; `said` tells what one does at this moment, and `onPoint(name)`
 * chooses among them, or none of them. `stars` are those of the chart.
 * With `low` it leaves more room for another window above it, and `onHeight(pixels)` is told how tall all of it is.
 * `instantOfWheel()` is where the wheel is on its way to `instant`, the moment of the chart. The others are as in RealSkyWindow.
 */
export default function RealSkyBeside({ instant, instantOfWheel, place, clock, zodiac, houseSystem, show, brightness, load, pointed, stars, low, onHeight, onPoint, onOpen, onHide }) {
  const inPane = Boolean(usePane())
  const box = useRef(null)
  const frame = useRef(null)
  const camera = useRef(null)
  const wheelBefore = useRef(null)
  const { dayOf, failed } = useDaysOf(load, instant, clock)
  const shownDay = useRef(null)

  const { painted, broken, picture } = useSkyPicture({
    frame, camera, place, controls: 26, small: true,
    scene: passed => {
      const wheel = instantOfWheel() ?? instant
      const speed = wheelBefore.current === null ? 0 : Math.abs(wheel - wheelBefore.current) / Math.max(1, passed) * 1000
      wheelBefore.current = wheel
      const at = speed > FOLLOWED ? instant : wheel
      const day = dayOf(at)
      if (day) shownDay.current = day
      const shift = zodiac === 'tropical' ? 0 : day?.ayanamsha
      return {
        instant: at, day, shift, show, brightness, houseSystem, pointed,
        housesOf: (sky, by) => housesInSky(houseSystem, place.latitude, sky.angles, by, (longitude, latitude) => onEcliptic(sky.ecliptic, longitude, latitude)),
      }
    },
  })

  // A new choice turns the sky, also when it was turned by hand before.
  const chosen = pointed?.find(item => item.chosen)?.name
  useEffect(() => { if (camera.current) delete camera.current.held }, [chosen])

  useLayoutEffect(() => {
    const observer = new ResizeObserver(() => onHeight(box.current.offsetHeight))
    observer.observe(box.current)
    return () => observer.disconnect()
  }, [onHeight])

  const finger = useRef(null)
  const moved = useRef(0)
  const name = place.name.split(',')[0]
  const ready = painted && (dayOf(instant) || shownDay.current)
  return (
    <BesideWindow box={box} whole title={t`Real sky · ${name}`} more="Open the large sky" onOpen={onOpen} onHide={onHide} className="sticky top-0 z-10">
      <button type="button" aria-label={t`The sky above ${name}. Open the large sky`} title="Click to open the large sky, drag to look around"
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
        style={inPane ? { touchAction: 'none' } : { touchAction: 'pan-y', aspectRatio: low ? '2 / 1' : '3 / 2' }} className={(inPane ? 'flex-1 min-h-0 ' : '') + 'relative block w-full overflow-hidden rounded bg-[#03070d] select-none cursor-pointer'}>
        <span ref={frame} className="absolute inset-0"/>
        {(broken || failed || !ready) && <span className="absolute inset-0 flex items-center justify-center px-4 text-[11px] text-slate-300">
          {broken === 'browser' ? 'This browser cannot draw the sky' : broken || failed ? 'Could not load the sky' : 'Calculating…'}
        </span>}
      </button>
      {pointed && <div role="group" aria-label="Turn the sky to" className="mt-2 flex flex-wrap justify-center gap-1">
        {pointed.map(item => (
          <button key={item.name} type="button" aria-pressed={item.chosen} onClick={() => onPoint(item.chosen ? null : item.name)}
            className="ps-1.5 pe-2.5 py-1 flex items-center gap-1.5 rounded-full text-[11px] text-slate-300 hover:text-white aria-pressed:bg-white/15 aria-pressed:text-white">
            <SkyMark name={item.name} stars={stars} brightness={brightness}/>{item.name}{item.said && <span className="text-[10px] text-slate-400">{item.said}</span>}
          </button>
        ))}
      </div>}
    </BesideWindow>
  )
}

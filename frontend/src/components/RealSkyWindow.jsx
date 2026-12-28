import { useEffect, useMemo, useRef, useState } from 'react'
import { neutralPart } from '../utils/brightness'
import { clockError, clockOf, dateName } from '../utils/calendar'
import { HOUSE_SYSTEMS, failsNearPoles } from '../utils/houses'
import { ZODIAC_META } from '../utils/planets'
import { SKY_BODIES, azimuthOf, bodyAt, crossings, heightOf, longitudeOf, onEcliptic, skyAt, windOf } from '../utils/realSky'
import { houseAt, housesInSky } from '../utils/skyHouses'
import { FIELD, clampHeight, dragSky, lookBy } from '../utils/skyLines'
import { useSkyPicture } from '../utils/skyPicture'
import { instantOf, localTime, moveTime } from '../utils/time'
import AstroGlyph from './AstroGlyph'
import Switch from './Switch'
import { t } from '../i18n'

const HOUR = 3600000
const PLAY_TIME = 60000 // ms for a day: slow enough to follow a planet by eye
const [NEAREST, WIDEST] = [2, 150] // degrees across the longer side
const CONTROLS = 190 // pixels at the bottom of the window
const BROKEN = {
  browser: 'This browser cannot draw the sky. Try another one, or update it.',
  lost: 'The picture was lost. Close the window and open it again.',
  stars: 'Could not load the stars. Close the window and try again.',
}
const UNSEEN = { Neptune: 'Too faint for the naked eye', Pluto: 'Too faint for the naked eye' }

const skyColor = height => height > 6 ? '#6f9fd0' : height > -0.8 ? '#c99a6b' : height > -6 ? '#7d6a86' : height > -12 ? '#3c4a74' : height > -18 ? '#25304f' : '#18203a'

// The day from midnight to midnight in the place, loaded once for each date.
function useDays(load, clock, instant) {
  const days = useRef(new Map())
  const [, setLoaded] = useState(0)
  const [failed, setFailed] = useState(false)
  const midnight = shift => {
    const local = localTime(instant, clock)
    return instantOf(Math.floor(local / (24 * HOUR)) * 24 * HOUR + shift * 24 * HOUR, clock)
  }
  const [start, next] = [midnight(0), midnight(1)]

  function want(from) {
    if (days.current.has(from)) return
    days.current.set(from, null)
    load(from).then(day => {
      days.current.set(from, { ...day, start: from })
      setLoaded(count => count + 1)
    }).catch(() => {
      days.current.delete(from)
      setFailed(true)
    })
  }

  useEffect(() => {
    setFailed(false)
    want(start)
  }, [start])

  return { day: days.current.get(start) || null, start, next, failed, prepare: () => want(next), retry: () => { setFailed(false); want(start) } }
}

const isStar = ({ star, at }) => star !== undefined || Boolean(at)

function describe({ day, sky, houses, chosen, place, clock, zodiac, start, next, stars }) {
  const v = chosen.at ? onEcliptic(sky.ecliptic, ...chosen.at) : chosen.star === undefined ? sky.bodies[chosen.name].direction : stars.direction(chosen.star)
  const height = Math.round(heightOf(v))
  const lines = [`${height === 0 ? 'On the horizon' : t`${Math.abs(height)}° ${height > 0 ? 'above' : 'below'} the horizon`} · ${windOf(azimuthOf(v))}`]
  if (isStar(chosen)) return ['Star', ...lines]
  const longitude = longitudeOf(sky, chosen.name, zodiac === 'tropical' ? 0 : day.ayanamsha)
  const [whole, minutes] = [Math.floor(longitude % 30), Math.floor(longitude % 1 * 60)]
  lines.unshift(`${ZODIAC_META[Math.floor(longitude / 30)].name} ${whole}°${String(minutes).padStart(2, '0')}′${houses ? t` · house ${houseAt(houses, longitude + (zodiac === 'tropical' ? 0 : day.ayanamsha))}` : ''}`)
  const found = crossings(day, place, chosen.name, start, next).map(({ rises, instant }) => `${t(rises ? 'rises' : 'sets')} ${clockOf(localTime(instant, clock))}`)
  const text = t(found.length ? found.join(' · ') : v[2] > 0 ? 'does not set this day' : 'does not rise this day')
  lines.push(text[0].toUpperCase() + text.slice(1))
  if (chosen.name === 'Moon') lines.push(t`${Math.round(sky.moonLit * 100)}% lit`)
  if (chosen.name === 'Sun' && sky.hidden > 0.001) lines.push(t`${sky.hidden > 0.9995 ? t('All@sun') : `${Math.min(99, Math.round(sky.hidden * 100))}%`} of it is behind the Moon`)
  if (UNSEEN[chosen.name]) lines.push(UNSEEN[chosen.name])
  return lines
}

const ROUND = 'w-9 h-9 shrink-0 flex items-center justify-center rounded-full text-slate-100 hover:bg-white/10 disabled:opacity-40'

function Arrow({ back, label, onClick }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} title={label} className={ROUND.replace('w-9', 'w-7')}>
      <svg viewBox="0 0 12 20" aria-hidden="true" className="w-1.5 h-2.5"><path d={back ? 'M10 2L2 10l8 8' : 'M2 2l8 8-8 8'} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/></svg>
    </button>
  )
}

/**
 * The real sky above `place` ({ name, latitude, longitude }), as someone standing there sees it. It opens at `instant`,
 * the moment of the chart, and does not move the chart until `onPick(instant)`.
 * `houseSystem` is the one of the chart; another can be chosen here, to see how it divides the sky.
 * `show` ({ figures, zodiac, houses, daylight }) tells what is switched on; the small sky beside the chart shows the same.
 * `pointed` is as for the small sky; it opens with a look at the chosen one.
 * `load(from)` gets the day that begins at that instant, see real_sky.py. `clock` is the clock of the place.
 */
export default function RealSkyWindow({ instant: chartInstant, place, clock, zodiac, houseSystem, show, onShowChange, brightness, load, pointed, onPick, onClose }) {
  const dialog = useRef(null)
  const frame = useRef(null) // the box with the two canvases
  const camera = useRef(null) // { azimuth, height, field }, and `to`, where it glides
  const [instant, setInstant] = useState(chartInstant)
  const [playing, setPlaying] = useState(false)
  const [chosen, setChosen] = useState(() => pointed?.find(item => item.chosen) || null) // { name }, with `star`, its number in the catalogue, or `at`, as in useSkyPicture, for a star
  const [system, setSystem] = useState(houseSystem)
  const marked = useMemo(() => pointed?.map(item => ({ ...item, chosen: item.name === chosen?.name })), [pointed, chosen])
  const { day, start, next, failed, prepare, retry } = useDays(load, clock, instant)
  const shownDay = useRef(null)
  if (day) shownDay.current = day

  const shift = zodiac === 'tropical' ? 0 : day?.ayanamsha
  const housesOf = (sky, by) => housesInSky(system, place.latitude, sky.angles, by, (longitude, latitude) => onEcliptic(sky.ecliptic, longitude, latitude))
  const path = useMemo(() => {
    if (!day || !chosen || isStar(chosen)) return null
    const points = []
    for (let at = start; at <= next; at += HOUR / 3) points.push({ v: bodyAt(day, at, place, chosen.name).direction, hour: (at - start) % HOUR ? null : Math.round(localTime(at, clock) / HOUR) % 24 })
    return { points }
  }, [day, chosen, start, next])

  // The picture is drawn in every frame from what is here now.
  const now = useRef({})
  now.current = { ...now.current, instant, day: day || shownDay.current, chosen, pointed: marked, show, brightness, shift: shift ?? now.current.shift, housesOf, path, playing, start, next }

  useEffect(() => {
    dialog.current.showModal()
  }, [])

  const { painted, broken, picture } = useSkyPicture({
    frame, camera, place, controls: CONTROLS,
    scene: passed => {
      const state = now.current
      if (state.playing) {
        state.instant += passed / PLAY_TIME * 24 * HOUR
        setInstant(state.instant)
      }
      return state
    },
  })
  const ready = Boolean(painted && now.current.day)

  // While it plays, the next day is asked for in good time.
  const soon = playing && next - instant < 8 * HOUR
  useEffect(() => { if (soon) prepare() }, [soon, start])

  function zoom(by) {
    const look = camera.current
    if (!look) return
    delete look.to
    look.field = Math.max(NEAREST, Math.min(WIDEST, look.field * by))
  }

  // React listens to the wheel passively, and then the page behind would move.
  useEffect(() => {
    const box = frame.current
    const onWheel = event => {
      event.preventDefault()
      zoom(Math.exp(Math.max(-60, Math.min(60, event.deltaY)) * (event.ctrlKey ? 0.012 : 0.004)))
    }
    box.addEventListener('wheel', onWheel, { passive: false })
    return () => box.removeEventListener('wheel', onWheel)
  }, [])

  const fingers = useRef(new Map())
  const moved = useRef(0)
  const pointer = {
    onPointerDown: event => {
      event.currentTarget.setPointerCapture(event.pointerId)
      if (!fingers.current.size) moved.current = 0
      fingers.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
    },
    onPointerMove: event => {
      const finger = fingers.current.get(event.pointerId)
      const { view } = picture.current
      if (!finger || !view) return
      const other = [...fingers.current].find(([id]) => id !== event.pointerId)?.[1]
      const [dx, dy] = [event.clientX - finger.x, event.clientY - finger.y]
      moved.current += Math.hypot(dx, dy)
      if (other) {
        const apart = point => Math.max(20, Math.hypot(point.x - other.x, point.y - other.y))
        zoom(apart(finger) / apart({ x: event.clientX, y: event.clientY }))
        moved.current += 10
      }
      dragSky(camera.current, view, dx, dy, other ? 0.5 : 1)
      Object.assign(finger, { x: event.clientX, y: event.clientY })
    },
    onPointerUp: event => {
      if (moved.current > 6 || fingers.current.size > 1) return
      const box = frame.current.getBoundingClientRect()
      const [x, y] = [event.clientX - box.left, event.clientY - box.top]
      const near = (picture.current.marks || []).map(mark => ({ ...mark, away: Math.hypot(mark.x - x, mark.y - y) })).filter(mark => mark.away < mark.reach).sort((a, b) => a.away - b.away)[0]
      setChosen(near ? { name: near.name, star: near.star, at: near.at } : null)
    },
    onLostPointerCapture: event => fingers.current.delete(event.pointerId),
    onKeyDown: event => {
      const step = camera.current ? camera.current.field / 12 : 0
      const by = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] }[event.key]
      if (by && camera.current) lookBy(camera.current, ...by)
      else if (event.key === '+' || event.key === '=') zoom(0.8)
      else if (event.key === '-') zoom(1.25)
      else return
      event.preventDefault()
    },
  }

  const sky = useMemo(() => day && skyAt(day, instant, place), [day, instant])

  function find(name) {
    setChosen({ name })
    const v = sky?.bodies[name].direction
    if (v && camera.current) camera.current.to = { azimuth: azimuthOf(v), height: clampHeight(heightOf(v)), field: Math.min(camera.current.field, FIELD) }
  }

  const light = useMemo(() => {
    if (!day) return 'rgba(148,163,184,0.4)'
    const colors = Array.from({ length: 49 }, (_, i) => skyColor(heightOf(bodyAt(day, start + (next - start) * i / 48, place, 'Sun').direction)))
    return `linear-gradient(to right, ${colors.join(',')})`
  }, [day, start, next])

  const local = localTime(instant, clock)
  const time = clockOf(local)
  const name = place.name.split(',')[0]
  const description = day && sky && chosen && (chosen.star === undefined || picture.current.direction)
    ? describe({ day, sky, houses: show.houses ? housesOf(sky, shift) : null, chosen, place, clock, zodiac, start, next, stars: picture.current }) : null
  const uncertain = clockError(local) >= 0.4
  const goTo = value => { setPlaying(false); setInstant(value) }
  const isMoved = Math.abs(instant - chartInstant) >= 30000

  return (
    <dialog ref={dialog} aria-label="Real sky" onClose={onClose} style={{ ...neutralPart(brightness), width: '100vw', height: '100dvh' }}
      className="m-0 p-0 max-w-none max-h-none border-0 bg-[#03070d] text-slate-100 overflow-hidden">
      <div ref={frame} {...pointer} tabIndex={0} role="img" aria-label={t`The sky above ${name}, ${dateName(local)}, ${time}. Drag to look around.`}
        className="absolute inset-0 touch-none select-none cursor-grab active:cursor-grabbing outline-none"/>

      <div className="absolute top-0 inset-x-0 p-4 sm:p-6 flex items-start justify-between gap-4 pointer-events-none" style={{ textShadow: '0 0 6px rgba(3,7,13,0.8)' }}>
        <div>
          <h2 className="text-[17px] sm:text-xl tracking-[0.18em] uppercase">Real Sky</h2>
          <p className="mt-1 text-[12px] text-slate-200">{name} · {dateName(local)}</p>
          {uncertain && <p className="mt-1 max-w-[17rem] text-[11px] text-slate-300">Clock time so long ago is not known exactly, so the sky may be turned a little.</p>}
          {description && <div aria-live={playing ? 'off' : 'polite'} className="mt-5">
            <p className="text-[14px] tracking-[0.08em] text-white">{chosen.name}</p>
            {description.map(line => <p key={line} className="mt-0.5 text-[12px] leading-relaxed text-slate-200">{line}</p>)}
          </div>}
        </div>
        <button type="button" onClick={() => dialog.current.close()} aria-label="Close" className="pointer-events-auto -m-2 p-3 text-slate-200 hover:text-white">
          <svg viewBox="0 0 12 12" aria-hidden="true" className="w-4 h-4"><path d="M1 1l10 10M11 1L1 11" stroke="currentColor" strokeWidth="1.2"/></svg>
        </button>
      </div>

      {(broken || failed || !ready) && <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 px-6 text-center text-[12px] text-slate-300 pointer-events-none">
        {BROKEN[broken] || (failed ? <>Could not load the sky of this day.<button type="button" onClick={retry} className="pointer-events-auto underline underline-offset-2 hover:text-white">Try again</button></> : 'Calculating…')}
      </div>}

      <div className="absolute bottom-0 inset-x-0 px-3 sm:px-6 pt-12 pb-3 sm:pb-5 pointer-events-none" style={{ background: 'linear-gradient(to top, rgba(3,7,13,0.88) 45%, transparent)' }}>
        <div className="mx-auto max-w-[1000px] pointer-events-auto">
          <div role="group" aria-label="Find in the sky" className="flex justify-center gap-0.5 sm:gap-2">
            {SKY_BODIES.map(body => {
              const above = sky && sky.bodies[body].direction[2] > 0
              const label = t`${body}, ${above ? 'above' : 'below'} the horizon`
              return (
                <button key={body} type="button" onClick={() => find(body)} aria-label={t`Find ${label}`} title={label} aria-pressed={chosen?.name === body}
                  className={'w-8 h-8 sm:w-9 sm:h-9 flex items-center justify-center rounded-full hover:bg-white/10 aria-pressed:bg-white/15 ' + (above ? '' : 'opacity-40')}>
                  <AstroGlyph name={body} size={19} color="#e2e8f0"/>
                </button>
              )
            })}
          </div>
          <div className="time-row mt-1 flex items-center gap-1 sm:gap-2">
            <button type="button" disabled={!ready} onClick={() => setPlaying(!playing)} aria-label={playing ? 'Stop' : 'Let the sky move'} className={ROUND + ' border border-slate-500/60'}>
              <svg viewBox="0 0 12 12" aria-hidden="true" className="w-3 h-3" fill="currentColor"><path d={playing ? 'M2 1h3v10H2zM7 1h3v10H7z' : 'M2.5 0.5l9 5.5-9 5.5z'}/></svg>
            </button>
            <Arrow back label="A day back" onClick={() => goTo(moveTime(instant, 'day', -1, clock))}/>
            <div className="relative flex-1 min-w-0 flex items-center">
              <span aria-hidden="true" className="absolute inset-x-0 h-[3px] rounded-full" style={{ background: light }}/>
              <input type="range" min={0} max={next - start - 60000} step={60000} value={Math.min(next - start - 60000, instant - start)} onChange={event => goTo(start + Number(event.target.value))}
                aria-label="Time of the day" aria-valuetext={time} className="quiet-range bare-range relative" style={{ width: '100%' }}/>
            </div>
            <Arrow label="A day on" onClick={() => goTo(moveTime(instant, 'day', 1, clock))}/>
            <span className="w-11 text-end text-[14px] tabular-nums">{time}</span>
          </div>
          <div className="mt-1 flex flex-wrap items-center justify-center gap-x-5">
            <Switch on={show.figures} onChange={on => onShowChange({ ...show, figures: on })}>Constellations</Switch>
            <Switch on={show.zodiac} onChange={on => onShowChange({ ...show, zodiac: on })}>Zodiac</Switch>
            <span className="flex items-center gap-2">
              <Switch on={show.houses} onChange={on => onShowChange({ ...show, houses: on })}>Houses</Switch>
              {show.houses && <select value={system} onChange={event => setSystem(event.target.value)} aria-label="House system" className="bg-[#091321] border border-white/15 rounded px-1.5 py-1 text-[11px] text-slate-100">
                {HOUSE_SYSTEMS.map(({ value, label }) => <option key={value} value={value} disabled={failsNearPoles(value, place.latitude)}>{label}</option>)}
              </select>}
            </span>
            <Switch on={show.daylight} onChange={on => onShowChange({ ...show, daylight: on })}>Daylight</Switch>
            <button type="button" disabled={!isMoved} onClick={() => { onPick(Math.round(instant / 60000) * 60000); dialog.current.close() }}
              className="py-1.5 text-[11px] text-slate-200 underline underline-offset-2 hover:text-white disabled:opacity-40">Chart for this moment</button>
            <span className="text-[10px] text-slate-500">Stars: <a href="https://www.astronexus.com/projects/hyg" target="_blank" rel="noreferrer" className="underline underline-offset-2 hover:text-slate-200">HYG</a>, CC BY-SA 4.0</span>
          </div>
        </div>
      </div>
    </dialog>
  )
}

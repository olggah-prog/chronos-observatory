import { useEffect, useMemo, useRef, useState } from 'react'
import { neutralPart } from '../utils/brightness'
import { clockOf, dateName, dateOf } from '../utils/calendar'
import { LUMINARIES, areaOf, bodiesAt, covers, drawGround, drawMoving, fromMap, heightAt, mansionAt, mapView, nearestFigure, siderealAt, skyOfYear, wayOf } from '../utils/chineseSky'
import { inRange, localTime, moveTime, yearSpan } from '../utils/time'
import AstroGlyph from './AstroGlyph'
import Switch from './Switch'

const DAY = 86400000
const PLAY_DAY = 260 // ms for a day: the Moon goes around in 7 seconds, the year in a minute and a half
const WIDEST_ZOOM = 9
const CONTROLS = { wide: 150, narrow: 186 } // pixels at the bottom of the window
const ROUND = 'h-9 shrink-0 flex items-center justify-center rounded-full text-slate-100 hover:bg-white/10 disabled:opacity-40 '

// The years around the chart, each loaded once.
function useYears(load, clock) {
  const years = useRef(new Map())
  const [, setLoaded] = useState(0)
  const [failed, setFailed] = useState(false)
  return {
    failed,
    of: number => years.current.get(number) || null,
    want: number => {
      if (years.current.has(number)) return
      years.current.set(number, null)
      setFailed(false)
      const { start } = yearSpan(number, clock)
      load(start).then(year => {
        years.current.set(number, { ...year, start, sky: skyOfYear(year) })
        setLoaded(count => count + 1)
      }).catch(() => {
        years.current.delete(number)
        setFailed(true)
      })
    },
  }
}

// Where the map lies in the window when it is not brought nearer.
function layoutOf(width, tall) {
  const wide = width > 900
  const controls = width > 760 ? CONTROLS.wide : CONTROLS.narrow
  const free = tall - controls - (wide ? 16 : 60)
  const radius = Math.max(90, Math.min(width / 2 - 8, free / 2))
  return { x: width / 2, y: tall - controls - 4 - radius, radius }
}

const held = (look, { radius }) => {
  const most = radius * (look.zoom - 1)
  const far = Math.hypot(look.x, look.y)
  const part = far > most ? most / far : 1
  return { zoom: look.zoom, x: look.x * part, y: look.y * part }
}

function Arrow({ back, label, disabled, onClick }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} aria-label={label} title={label} className={ROUND + 'w-7'}>
      <svg viewBox="0 0 12 20" aria-hidden="true" className="w-1.5 h-2.5"><path d={back ? 'M10 2L2 10l8 8' : 'M2 2l8 8-8 8'} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/></svg>
    </button>
  )
}

/**
 * A Chinese star map with the Sun, Moon, planets and bright comets of the chart, which move with the days of the year.
 * It opens at `instant`, the moment of the chart, and does not move the chart until `onPick(instant)`. `mansions` are the 28 of the chart.
 * `load(from)` gets the year that begins at that instant, see chinese_sky.py. Without a known time (`dayOnly`) there is no horizon.
 */
export default function ChineseSkyWindow({ instant: chartInstant, place, clock, mansions, dayOnly, brightness, load, onPick, onClose }) {
  const dialog = useRef(null)
  const frame = useRef(null)
  const [ground, moving] = [useRef(null), useRef(null)]
  const [size, setSize] = useState(null) // { width, tall }
  const [look, setLook] = useState({ zoom: 1, x: 0, y: 0 })
  const [instant, setInstant] = useState(chartInstant)
  const [playing, setPlaying] = useState(false)
  const [chosen, setChosen] = useState(null) // { body }, { figure } or { mansion }
  const [withHorizon, setWithHorizon] = useState(!dayOnly)
  const [fonts, setFonts] = useState(0)
  const years = useYears(load, clock)
  const labels = useRef([])
  const marks = useRef([])

  const local = localTime(instant, clock)
  const number = dateOf(local).year
  const span = yearSpan(number, clock)
  const loaded = years.of(number)
  const shown = useRef(null)
  if (covers(loaded, instant)) shown.current = loaded
  const year = covers(shown.current, instant) ? shown.current : null

  useEffect(() => { years.want(number) }, [number])
  // While it plays, the next year is asked for in good time.
  const soon = playing && span.end - instant < 60 * DAY
  useEffect(() => { if (soon && inRange(span.end)) years.want(number + 1) }, [soon, number])

  useEffect(() => {
    dialog.current.showModal()
    const measure = () => {
      const box = frame.current.getBoundingClientRect()
      setSize({ width: Math.round(box.width), tall: Math.round(box.height) })
    }
    measure()
    document.fonts?.ready.then(() => setFonts(1))
    const observer = new ResizeObserver(measure)
    observer.observe(frame.current)
    return () => observer.disconnect()
  }, [])

  const now = useRef({})
  now.current = { instant, years, clock }
  useEffect(() => {
    if (!playing) return
    let request
    let before = performance.now()
    const step = time => {
      request = requestAnimationFrame(step)
      const next = now.current.instant + Math.min(100, time - before) / PLAY_DAY * DAY
      before = time
      if (!inRange(next)) return setPlaying(false)
      // At the turn of the year it waits for the next one.
      if (covers(now.current.years.of(dateOf(localTime(next, now.current.clock)).year), next)) setInstant(next)
    }
    request = requestAnimationFrame(step)
    return () => cancelAnimationFrame(request)
  }, [playing])

  const base = size && layoutOf(size.width, size.tall)
  const sky = (year || shown.current)?.sky
  const view = useMemo(() => base && sky && mapView(base, look, sky.mansions), [size, look, sky])

  function penOf(canvas) {
    const ratio = Math.min(2, window.devicePixelRatio || 1)
    const [width, tall] = [size.width * ratio, size.tall * ratio].map(Math.round)
    if (canvas.width !== width || canvas.height !== tall) Object.assign(canvas, { width, height: tall })
    const pen = canvas.getContext('2d')
    pen.setTransform(ratio, 0, 0, ratio, 0, 0)
    return pen
  }

  useEffect(() => {
    if (view) labels.current = drawGround(penOf(ground.current), view, sky, { latitude: place.latitude, names: mansions, ...size })
  }, [view, fonts])

  const bodies = useMemo(() => year && bodiesAt(year, instant), [year, instant])
  const sidereal = year && siderealAt(year, instant, chartInstant, place.longitude)
  const way = useMemo(() => year && chosen?.body ? wayOf(year, chosen.body) : null, [year, chosen])
  useEffect(() => {
    if (!view || !bodies) return
    marks.current = drawMoving(penOf(moving.current), view, sky, {
      bodies, chosen, way, names: mansions, brightness, horizon: withHorizon && !dayOnly ? { sidereal, latitude: place.latitude } : null, ...size,
    })
  }, [view, bodies, chosen, way, withHorizon, brightness, fonts])

  function zoomAt(by, x, y) {
    setLook(before => {
      const zoom = Math.max(1, Math.min(WIDEST_ZOOM, before.zoom * by))
      const part = zoom / before.zoom
      const [dx, dy] = [x - base.x, y - base.y]
      return held({ zoom, x: dx - (dx - before.x) * part, y: dy - (dy - before.y) * part }, base)
    })
  }
  const zoom = useRef(null)
  zoom.current = base && zoomAt

  // React listens to the wheel passively, and then the page behind would move.
  useEffect(() => {
    const box = frame.current
    const onWheel = event => {
      event.preventDefault()
      const { left, top } = box.getBoundingClientRect()
      zoom.current?.(Math.exp(-Math.max(-60, Math.min(60, event.deltaY)) * (event.ctrlKey ? 0.012 : 0.004)), event.clientX - left, event.clientY - top)
    }
    box.addEventListener('wheel', onWheel, { passive: false })
    return () => box.removeEventListener('wheel', onWheel)
  }, [])

  function pick(x, y) {
    if (!view) return setChosen(null)
    const near = marks.current.map(mark => ({ ...mark, away: Math.hypot(mark.x - x, mark.y - y) })).sort((a, b) => a.away - b.away)[0]
    if (near?.away < 17) return setChosen({ body: near.name })
    const at = fromMap(view, x, y)
    if (at.isRim) return setChosen({ mansion: mansionAt(sky.mansions, at.ra).index })
    if (at.part > 1) return setChosen(null)
    const label = labels.current.find(({ box: [a, b, w, h] }) => x > a - 2 && x < a + w + 2 && y > b - 2 && y < b + h + 2)
    if (label) return setChosen({ figure: label.figure })
    const figure = nearestFigure(view, sky, x, y)
    setChosen(figure === null ? null : { figure })
  }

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
      if (!finger || !base) return
      const other = [...fingers.current].find(([id]) => id !== event.pointerId)?.[1]
      const [dx, dy] = [event.clientX - finger.x, event.clientY - finger.y]
      moved.current += Math.hypot(dx, dy)
      if (other) {
        const apart = point => Math.max(20, Math.hypot(point.x - other.x, point.y - other.y))
        zoomAt(apart({ x: event.clientX, y: event.clientY }) / apart(finger), (event.clientX + other.x) / 2, (event.clientY + other.y) / 2)
        moved.current += 10
      }
      setLook(before => held({ ...before, x: before.x + dx * (other ? 0.5 : 1), y: before.y + dy * (other ? 0.5 : 1) }, base))
      Object.assign(finger, { x: event.clientX, y: event.clientY })
    },
    onPointerUp: event => {
      if (moved.current > 6 || fingers.current.size > 1) return
      const { left, top } = frame.current.getBoundingClientRect()
      pick(event.clientX - left, event.clientY - top)
    },
    onLostPointerCapture: event => fingers.current.delete(event.pointerId),
    onKeyDown: event => {
      if (!base) return
      const by = { ArrowLeft: [60, 0], ArrowRight: [-60, 0], ArrowUp: [0, 60], ArrowDown: [0, -60] }[event.key]
      if (by) setLook(before => held({ ...before, x: before.x + by[0], y: before.y + by[1] }, base))
      else if (event.key === '+' || event.key === '=') zoomAt(1.3, base.x, base.y)
      else if (event.key === '-') zoomAt(1 / 1.3, base.x, base.y)
      else return
      event.preventDefault()
    },
  }

  const name = place.name.split(',')[0]
  const inMansion = ra => {
    const { index, degrees } = mansionAt(sky.mansions, ra)
    return `${degrees.toFixed(1)}° in ${mansions[index].pinyin} ${mansions[index].chinese}, ${mansions[index].meaning}`
  }

  function describe() {
    if (chosen.figure !== undefined) {
      const figure = sky.figures[chosen.figure]
      return { title: `${figure.chinese} ${figure.pinyin}`, lines: [figure.meaning, areaOf(figure, mansions), figure.members.length > 1 ? `${figure.members.length} stars` : 'One star'] }
    }
    if (chosen.mansion !== undefined) {
      const mansion = mansions[chosen.mansion]
      const inside = bodies.filter(({ place: [ra] }) => mansionAt(sky.mansions, ra).index === chosen.mansion).map(body => body.name)
      return { title: `${mansion.chinese} ${mansion.pinyin}`, lines: [mansion.meaning, `Lunar mansion ${mansion.number} of 28`, inside.length ? `Here now: ${inside.join(', ')}` : 'Empty now'] }
    }
    const body = bodies.find(item => item.name === chosen.body)
    if (!body) return { title: chosen.body, lines: ['Not to be seen on this day'] }
    const old = LUMINARIES[body.name]
    return {
      title: old ? `${old.chinese} ${old.pinyin}` : `彗 ${body.name}`,
      lines: [
        old ? (old.meaning === body.name ? body.name : `${body.name}, ${old.meaning}`) : 'Comet, a “broom star”', inMansion(body.place[0]),
        !dayOnly && `${heightAt(body.place, sidereal, place.latitude) > 0 ? 'Above' : 'Below'} the horizon in ${name}`, 'The white line is its way through this year',
      ],
    }
  }
  const card = chosen && sky && bodies ? describe() : null

  const goTo = value => { setPlaying(false); if (inRange(value)) setInstant(value) }
  const dayNumber = Math.floor((instant - span.start) / DAY)
  const lastDay = Math.round((span.end - span.start) / DAY) - 1
  const isMoved = Math.abs(instant - chartInstant) >= 30000
  // Whole days from the chart, so that the hour stays that of the chart.
  const settled = chartInstant + Math.round((instant - chartInstant) / DAY) * DAY

  return (
    <dialog ref={dialog} aria-label="Chinese sky" onClose={onClose} style={{ ...neutralPart(brightness), width: '100vw', height: '100dvh' }}
      className="m-0 p-0 max-w-none max-h-none border-0 bg-[#0a0807] text-slate-100 overflow-hidden">
      <div ref={frame} {...pointer} tabIndex={0} role="img" aria-label={`Chinese star map for ${dateName(local)}. Use plus and minus to bring it nearer.`}
        className={'absolute inset-0 touch-none select-none outline-none ' + (look.zoom > 1 ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer')}>
        <canvas ref={ground} className="absolute inset-0 w-full h-full"/>
        <canvas ref={moving} className="absolute inset-0 w-full h-full"/>
      </div>

      <div className="absolute top-0 inset-x-0 p-4 sm:p-6 flex items-start justify-between gap-4 pointer-events-none" style={{ textShadow: '0 0 6px #0a0807, 0 0 3px #0a0807' }}>
        <div className="max-w-[15rem]">
          <h2 className="text-[17px] sm:text-xl tracking-[0.18em] uppercase">Chinese Sky</h2>
          <p className="mt-1 text-[12px] text-slate-200">{dateName(local)}{!dayOnly && ` · ${clockOf(localTime(chartInstant, clock))} · ${name}`}</p>
          {card && <div aria-live={playing ? 'off' : 'polite'} className={'mt-3 sm:mt-6 ' + (look.zoom > 1 ? '-mx-3 px-3 py-2 rounded bg-[#0a0807]/85' : '')}>
            <p className="text-[20px] text-white" style={{ fontFamily: '"Songti TC","Songti SC",STSong,"Noto Serif CJK TC","AR PL UMing TW",serif' }}>{card.title}</p>
            {card.lines.filter(Boolean).map(line => <p key={line} className="mt-0.5 text-[12px] leading-relaxed text-slate-200">{line}</p>)}
          </div>}
        </div>
        <button type="button" onClick={() => dialog.current.close()} aria-label="Close" className="pointer-events-auto -m-2 p-3 text-slate-200 hover:text-white">
          <svg viewBox="0 0 12 12" aria-hidden="true" className="w-4 h-4"><path d="M1 1l10 10M11 1L1 11" stroke="currentColor" strokeWidth="1.2"/></svg>
        </button>
      </div>

      {(years.failed || !bodies) && <div role="status" className="absolute inset-x-0 top-1/3 flex flex-col items-center gap-3 px-6 text-center text-[12px] text-slate-200 pointer-events-none">
        {years.failed ? <>Could not load this year.<button type="button" onClick={() => years.want(number)} className="pointer-events-auto underline underline-offset-2 hover:text-white">Try again</button></> : 'Calculating…'}
      </div>}

      <div className="absolute bottom-0 inset-x-0 px-3 sm:px-6 pt-3 pb-3 sm:pb-4 bg-[#0a0807]/90">
        <div className="mx-auto max-w-[900px]">
          <div role="group" aria-label="Find on the map" className="flex justify-center gap-0.5 sm:gap-2">
            {Object.entries(LUMINARIES).map(([body, { pinyin }]) => (
              <button key={body} type="button" onClick={() => setChosen(chosen?.body === body ? null : { body })} aria-label={`${body}, ${pinyin}`} title={`${body}, ${pinyin}`} aria-pressed={chosen?.body === body}
                className="w-9 h-9 flex items-center justify-center rounded-full hover:bg-white/10 aria-pressed:bg-white/15">
                <AstroGlyph name={body} size={19} color="#e2e8f0"/>
              </button>
            ))}
          </div>
          <div className="mt-1 flex items-center gap-1 sm:gap-2">
            <button type="button" disabled={!bodies} onClick={() => { if (playing) setInstant(settled); setPlaying(!playing) }} aria-label={playing ? 'Stop' : 'Let the days go by'} className={ROUND + 'w-9 border border-slate-500/60'}>
              <svg viewBox="0 0 12 12" aria-hidden="true" className="w-3 h-3" fill="currentColor"><path d={playing ? 'M2 1h3v10H2zM7 1h3v10H7z' : 'M2.5 0.5l9 5.5-9 5.5z'}/></svg>
            </button>
            <Arrow back label="A year back" disabled={!inRange(moveTime(instant, 'year', -1, clock))} onClick={() => goTo(moveTime(settled, 'year', -1, clock))}/>
            <input type="range" min={0} max={lastDay} step={1} value={Math.max(0, Math.min(lastDay, dayNumber))} onChange={event => goTo(settled + (Number(event.target.value) - Math.floor((settled - span.start) / DAY)) * DAY)}
              aria-label="Day of the year" aria-valuetext={dateName(local)} className="quiet-range flex-1 min-w-0" style={{ width: '100%' }}/>
            <Arrow label="A year on" disabled={!inRange(moveTime(instant, 'year', 1, clock))} onClick={() => goTo(moveTime(settled, 'year', 1, clock))}/>
            <span className="w-24 text-right text-[12px] tabular-nums whitespace-nowrap">{dateName(local)}</span>
          </div>
          <div className="mt-1 flex flex-wrap items-center justify-center gap-x-5">
            {!dayOnly && <Switch on={withHorizon} onChange={setWithHorizon}>Horizon</Switch>}
            {look.zoom > 1 && <button type="button" onClick={() => setLook({ zoom: 1, x: 0, y: 0 })} className="py-1.5 text-[11px] text-slate-200 underline underline-offset-2 hover:text-white">Whole map</button>}
            <button type="button" disabled={!isMoved} onClick={() => { onPick(settled); dialog.current.close() }}
              className="py-1.5 text-[11px] text-slate-200 underline underline-offset-2 hover:text-white disabled:opacity-40">Chart for this day</button>
            <span className="text-[10px] text-slate-400">Constellations of the 3rd century: <a href="https://github.com/Stellarium/stellarium/tree/master/skycultures/chinese_chenzhuo" target="_blank" rel="noreferrer" className="underline underline-offset-2 hover:text-slate-200">Yang Boshun</a>, CC BY-SA 4.0 · Milky Way: <a href="/licenses/d3-celestial-BSD.txt" target="_blank" rel="noreferrer" className="underline underline-offset-2 hover:text-slate-200">d3-celestial</a></span>
          </div>
        </div>
      </div>
    </dialog>
  )
}

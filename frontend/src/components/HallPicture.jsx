import { useEffect, useMemo, useRef } from 'react'
import { EGYPT, decansOfYear, readNight } from '../utils/decans'
import { PRAGUE, readDial } from '../utils/astrolabe'
import { bodiesAt as babylonianBodies, skyOfYear as babylonianSky } from '../utils/babylonianSky'
import { dateOf, midnightOf } from '../utils/calendar'
import { bodiesAt as chineseBodies, drawGround, drawMoving, mapView, skyOfYear as chineseSky } from '../utils/chineseSky'
import { DAYS, SLOTS, discNewMoons, discStart, elongationAt, positionAt, sunLongitude, yearNumbers } from '../utils/gdanskClock'
import { RADIUS, discContents, discView, drawDisc, drawPlate } from '../utils/gdanskPainter'
import { eased, mayaDay } from '../utils/maya'
import { dayOfYear, daysOfYear } from '../utils/pleiadesYear'
import { covers, norm, siderealAt, turnedAt } from '../utils/skyYear'
import { instantOf, localTime } from '../utils/time'
import { cycleStart, jupiterAt, yearAt } from '../utils/yearAnimals'
import AstrolabeDial from './AstrolabeDial'
import BabylonianMap from './BabylonianMap'
import { MayaWheels } from './MayaPictures'
import NutSky from './NutSky'
import PleiadesDial from './PleiadesDial'
import YearAnimalsDial from './YearAnimalsDial'

const DAY = 86400000
const nothing = () => {}
const NOTHING_LIT = { path: null, month: null, road: false, signs: false }
const ALL_DAYS = Array.from({ length: SLOTS }, (_, i) => i)
const HORIZON_AT = 25 // degrees north, where there is no place: only the small circle of the map depends on it

// The canvases are drawn as if they were this many times larger, so that lines and symbols come out finer than in the window.
const FINER = 1.75

function penOf(canvas, width) {
  const ratio = Math.min(2, window.devicePixelRatio || 1)
  const pixels = Math.round(width * ratio)
  if (canvas.width !== pixels) Object.assign(canvas, { width: pixels, height: pixels })
  return { pen: canvas.getContext('2d'), ratio }
}

function Egypt({ year, instant, place }) {
  const places = useMemo(() => decansOfYear(year), [year])
  const { latitude, longitude } = place || EGYPT
  const night = useMemo(() => readNight(year, places, instant, turnedAt(year, instant, longitude), latitude), [year, places, instant, latitude, longitude])
  return <NutSky bare night={night} chosen={null} onChoose={nothing} pixels={1}/>
}

function Babylon({ year, instant, width, brightness }) {
  const sky = useMemo(() => babylonianSky(year), [year])
  const bodies = useMemo(() => babylonianBodies(year, sky, instant), [year, sky, instant])
  return <BabylonianMap bare sky={sky} bodies={bodies} elongation={norm(bodies[1].longitude - bodies[0].longitude)} way={null} shift={year.ayanamsha} chosen={null} lit={NOTHING_LIT}
    brightness={brightness} scale={width / 584 * FINER} onChoose={nothing}/>
}

function Animals({ cycleOf, instant, clock, brightness }) {
  const local = localTime(instant, clock)
  const now = yearAt(cycleOf, { instant, local }, dateOf(local).year, false)
  const last = useRef(null)
  if (now) last.current = { now, first: cycleStart(now.year), jupiter: jupiterAt(cycleOf(cycleStart(now.year)), instant) }
  return last.current && <YearAnimalsDial bare {...last.current} chosen={null} animal={null} brightness={brightness} onYear={nothing} onAnimal={nothing} onChoose={nothing}/>
}

function China({ year, instant, chartInstant, place, mansions, hasTime, width, brightness }) {
  const [ground, moving] = [useRef(null), useRef(null)]
  const sky = useMemo(() => chineseSky(year), [year])
  const size = width * FINER
  const view = useMemo(() => mapView({ x: size / 2, y: size / 2, radius: size / 2 - 2 }, { zoom: 1, x: 0, y: 0 }, sky.mansions), [size, sky])
  const latitude = place?.latitude ?? HORIZON_AT
  const start = canvas => {
    const { pen, ratio } = penOf(canvas, width)
    pen.setTransform(ratio / FINER, 0, 0, ratio / FINER, 0, 0)
    return pen
  }
  useEffect(() => { drawGround(start(ground.current), view, sky, { latitude, names: mansions, bare: true, width: size, tall: size }) }, [view, sky, latitude, mansions])
  useEffect(() => {
    drawMoving(start(moving.current), view, sky, {
      bodies: chineseBodies(year, instant), chosen: null, way: null, names: mansions, brightness, width: size, tall: size,
      horizon: place && hasTime ? { sidereal: siderealAt(year, instant, chartInstant, place.longitude), latitude } : null,
    })
  }, [view, sky, instant, mansions, brightness])
  return <>
    <canvas ref={ground} className="absolute inset-0 w-full h-full"/>
    <canvas ref={moving} className="absolute inset-0 w-full h-full"/>
  </>
}

function Maya({ chartInstant, instant, clock }) {
  const passed = (instant - chartInstant) / DAY
  const day = mayaDay(localTime(chartInstant, clock)) + Math.floor(passed)
  const turn = eased(passed - Math.floor(passed))
  return <MayaWheels bare day={day} turn={{ number: turn, sign: turn, haab: turn }} chosen={null} onChoose={nothing}/>
}

function Prague({ year, instant, place, brightness }) {
  const { latitude, longitude } = place || PRAGUE
  const dial = useMemo(() => readDial(year, instant, turnedAt(year, instant, longitude), latitude), [year, instant, latitude, longitude])
  return <AstrolabeDial bare dial={dial} latitude={latitude} obliquity={year.obliquity} shift={0} chosen={null} withPlanets={false} brightness={brightness} onChoose={nothing}/>
}

function Gdansk({ year, instant, clock, width, brightness }) {
  const canvas = useRef(null)
  const discs = useRef(new Map()) // the disc of a year, drawn once and then only turned
  const local = localTime(instant, clock)
  const number = dateOf(local).year
  const contents = useMemo(() => {
    const start = discStart(number)
    const last = year.start + (year.places.Sun.length - 1) * DAY
    const sunDegrees = DAYS.map(({ month, day }) => sunLongitude(year, Math.min(last, instantOf(midnightOf(number, month, day) + DAY / 2, clock))))
    return discContents({ start, moons: discNewMoons(start), numbers: yearNumbers(number), sunDegrees })
  }, [year, number])

  useEffect(() => {
    const { pen, ratio } = penOf(canvas.current, width)
    const view = discView(width, width, false, null)
    const wide = Math.ceil(2 * (RADIUS + 1) * view.unit * ratio)
    const kept = discs.current
    if (kept.get(number)?.contents !== contents || kept.get(number).wide !== wide) {
      const disc = document.createElement('canvas')
      disc.width = disc.height = wide
      const discPen = disc.getContext('2d')
      discPen.setTransform(ratio * view.unit, 0, 0, ratio * view.unit, wide / 2, wide / 2)
      drawDisc(discPen, contents, 0, { slots: ALL_DAYS, small: true })
      kept.set(number, { contents, wide, disc })
    }
    pen.setTransform(1, 0, 0, 1, 0, 0)
    pen.clearRect(0, 0, canvas.current.width, canvas.current.height)
    pen.setTransform(ratio * view.unit, 0, 0, ratio * view.unit, ratio * view.x, ratio * view.y)
    const position = positionAt(local)
    const half = wide / 2 / view.unit / ratio
    pen.save()
    pen.rotate(position / SLOTS * 2 * Math.PI)
    pen.drawImage(kept.get(number).disc, -half, -half, 2 * half, 2 * half)
    pen.restore()
    drawPlate(pen, contents, { position, turning: 0, numbersOf: yearNumbers, elongation: elongationAt(year, instant), chosen: null, brightness, near: false })
  }, [contents, instant, width, brightness])
  return <canvas ref={canvas} className="absolute inset-0 w-full h-full"/>
}

function Pleiades({ pleiades, instant, chartInstant, clock }) {
  const days = useMemo(() => pleiades && daysOfYear(pleiades, dateOf(localTime(chartInstant, clock)).year), [pleiades, chartInstant, clock])
  return days && <PleiadesDial bare irish days={days} hand={dayOfYear(localTime(instant, clock))}/>
}

const PICTURES = {
  'pleiades-year': Pleiades,
  'egyptian-night': Egypt, 'babylonian-sky': Babylon, 'year-animals': Animals, 'chinese-sky': China, 'maya-calendar': Maya, 'prague-astrolabe': Prague, 'gdansk-clock': Gdansk,
}
const WITHOUT_YEAR = ['year-animals', 'maya-calendar', 'pleiades-year']

/**
 * The small picture of an instrument at `instant`, drawn by the same code as in its window but without words. `yearOf(number)` and
 * `cycleOf(first)` give what the server has sent, or null, and `pleiades` are the years of them at the place; while the next year is on its way, the last picture stays.
 */
export default function HallPicture({ id, instant, yearOf, ...rest }) {
  const Picture = PICTURES[id]
  const last = useRef(null)
  const year = yearOf(dateOf(localTime(instant, rest.clock)).year)
  if (covers(year, instant)) last.current = { year, instant }
  if (WITHOUT_YEAR.includes(id)) return <Picture instant={instant} {...rest}/>
  return last.current && <Picture year={last.current.year} instant={last.current.instant} {...rest}/>
}

import { useEffect, useMemo, useRef, useState } from 'react'
import GLYPHS from '../data/astro_glyphs.json'
import FIGURES from '../data/sky_figures.json'
import starsFile from '../data/sky_stars.bin?url'
import { brightPlanet, neutralPart } from '../utils/brightness'
import { clockError, clockOf, dateName } from '../utils/calendar'
import { HOUSE_SYSTEMS, failsNearPoles } from '../utils/houses'
import { PLANET_META, ZODIAC_META } from '../utils/planets'
import { SKY_BODIES, azimuthOf, bodyAt, crossings, fromScreen, heightOf, longitudeOf, onEcliptic, readStars, skyAt, starsInYear, toScreen, towards, turn, viewOf, windOf } from '../utils/realSky'
import { houseAt, housesInSky } from '../utils/skyHouses'
import { createPainter, discsOf, lightOf } from '../utils/skyPainter'
import { instantOf, localTime, moveTime } from '../utils/time'
import AstroGlyph from './AstroGlyph'
import Switch from './Switch'

const HOUR = 3600000
const PLAY_TIME = 60000 // ms for a day: slow enough to follow a planet by eye
const [NEAREST, WIDEST] = [2, 150] // degrees across the longer side
const FIELD = 110
const CONTROLS = 190 // pixels at the bottom of the window
const LEAST_DISC = 12 // pixels: the Sun and Moon are not drawn smaller
const VIOLET = '190,168,255'
const GOLD = '255,211,107'
const FONT = '"Share Tech Mono", ui-monospace, monospace'
const WINDS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']
const SHAPES = Object.fromEntries(Object.entries(GLYPHS).map(([name, path]) => [name, new Path2D(path)]))
const STAR_NAMES = new Map(FIGURES.names)
const UNSEEN = { Neptune: 'Too faint for the naked eye', Pluto: 'Too faint for the naked eye' }

const calm = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
const nearTurn = (from, to) => (to - from + 540) % 360 - 180
const clampHeight = value => Math.max(-60, Math.min(89, value))

const WEIGHTS = { Sun: 3, Moon: 3, Uranus: 0.3, Neptune: 0.2, Pluto: 0 }

/** Where to look first: to the side on which most stands above the horizon, or to where planets culminate. */
function firstLook(sky, latitude, width, tall) {
  const wide = width > tall
  const up = [...SKY_BODIES.map(name => ({ v: sky.bodies[name].direction, weight: WEIGHTS[name] ?? 1 })), ...sky.comets.map(comet => ({ v: comet.direction, weight: 4 }))].filter(({ v }) => v[2] > 0.03)
  const usual = latitude < 0 ? 0 : 180
  const reach = wide ? 44 : 24 // degrees to each side that are well in view
  let best = { azimuth: usual, worth: 0.5, height: 0 }
  for (let azimuth = 0; azimuth < 360; azimuth += 3) {
    let [worth, height] = [0, 0]
    for (const { v, weight } of up) {
      const share = weight * Math.max(0, 1 - (nearTurn(azimuth, azimuthOf(v)) / reach) ** 4)
      worth += share
      height += share * heightOf(v)
    }
    if (worth > best.worth + 0.01) best = { azimuth, worth, height: height / worth }
  }
  const height = wide ? Math.max(23, Math.min(48, best.height * 0.8)) : Math.max(30, Math.min(50, best.height))
  // The horizon stays above the controls, unless what is to be seen stands high.
  const { scale } = viewOf({ azimuth: 0, height: 0, field: FIELD }, width, tall)
  const lowest = 2 * Math.atan(Math.max(0, tall / 2 - CONTROLS) / scale) * 180 / Math.PI
  return { azimuth: best.azimuth, height: Math.max(best.height - 22, Math.min(height, lowest)), field: FIELD }
}

// Words and symbols keep out of each other's way: the first place that is free is taken.
function makeRoom() {
  const taken = []
  return {
    take: box => taken.push(box),
    find: boxes => {
      const free = boxes.find(([x, y, w, h]) => !taken.some(([a, b, c, d]) => x < a + c && a < x + w && y < b + d && b < y + h))
      if (free) taken.push(free)
      return free
    },
  }
}

function drawGlyph(pen, name, x, y, size, color) {
  pen.save()
  pen.translate(x, y)
  pen.scale(size / 1000, size / 1000)
  pen.fillStyle = color
  pen.fill(SHAPES[name])
  pen.restore()
}

function drawLine(pen, view, points, color, width, dash = []) {
  pen.beginPath()
  let last = null
  for (const point of points) {
    const at = toScreen(view, point)
    if (at.depth < -0.55) { last = null; continue }
    if (last) pen.lineTo(at.x, at.y)
    else pen.moveTo(at.x, at.y)
    last = at
  }
  pen.setLineDash(dash)
  pen.strokeStyle = color
  pen.lineWidth = width
  pen.stroke()
  pen.setLineDash([])
}

// The same line, fainter below the horizon.
function drawAcross(pen, view, points, color, [above, below], width) {
  let part = []
  points.forEach((point, i) => {
    part.push(point)
    const next = points[i + 1]
    if (next && next[2] > -0.001 === point[2] > -0.001) return
    if (next) part.push(next)
    drawLine(pen, view, part, `rgba(${color},${point[2] > -0.001 ? above : below})`, width)
    part = []
  })
}

// Lines, symbols and words over the painted sky.
function drawOver(pen, { view, sky, discs, light, stars, shift, houses, chosen, path, show, brightness, field }) {
  const { width, tall } = view
  pen.clearRect(0, 0, width, tall)
  const room = makeRoom()
  const inside = ({ x, y, depth }, margin = 0) => depth > -0.5 && x > -margin && x < width + margin && y > -margin && y < tall + margin
  const write = (text, x, y, color, size = 11, align = 'center') => {
    pen.font = `${size}px ${FONT}`
    pen.textAlign = align
    pen.textBaseline = 'middle'
    pen.lineJoin = 'round'
    pen.strokeStyle = 'rgba(3,7,13,0.3)'
    pen.lineWidth = 2.5
    pen.strokeText(text, x, y)
    pen.fillStyle = color
    pen.fillText(text, x, y)
  }
  const dusk = 0.3 + 0.7 * light.dark
  const placed = SKY_BODIES.map(name => {
    const disc = name === 'Sun' ? discs.sun : name === 'Moon' ? discs.moon : null
    const at = disc || toScreen(view, sky.bodies[name].direction)
    const mark = { name, x: at.x, y: at.y, depth: at.depth, radius: disc ? disc.radius : 5, above: sky.bodies[name].direction[2] > 0 }
    room.take([at.x - mark.radius, at.y - mark.radius, 2 * mark.radius, 2 * mark.radius])
    return mark
  })

  // The horizon, with the directions of the compass.
  drawLine(pen, view, Array.from({ length: 181 }, (_, i) => towards(i * 2, 0)), 'rgba(200,214,235,0.34)', 1)
  WINDS.forEach((name, i) => {
    const [at, below] = [toScreen(view, towards(i * 45, 0)), toScreen(view, towards(i * 45, -0.4))]
    if (!inside(at)) return
    const length = Math.hypot(below.x - at.x, below.y - at.y) || 1
    const [x, y] = [(below.x - at.x) / length, (below.y - at.y) / length]
    pen.beginPath()
    pen.moveTo(at.x, at.y)
    pen.lineTo(at.x + x * 6, at.y + y * 6)
    pen.strokeStyle = 'rgba(200,214,235,0.6)'
    pen.lineWidth = 1
    pen.stroke()
    write(name, at.x + x * 17, at.y + y * 17, i % 2 ? 'rgba(170,184,205,0.6)' : 'rgba(226,232,240,0.95)', i % 2 ? 10 : 13)
    room.take([at.x + x * 17 - 10, at.y + y * 17 - 8, 20, 16])
  })

  if (show.figures) {
    for (const above of [true, false]) {
      pen.beginPath()
      for (const { lines } of FIGURES.constellations) {
        for (const [a, b] of lines) {
          const [from, to] = [stars.direction(a), stars.direction(b)]
          if (from[2] + to[2] > 0 !== above) continue
          const [p, q] = [toScreen(view, from), toScreen(view, to)]
          if (p.depth < -0.3 || q.depth < -0.3 || !(inside(p, 60) || inside(q, 60))) continue
          // The lines stop short of the stars.
          const gap = Math.min(0.3, 5 / (Math.hypot(q.x - p.x, q.y - p.y) || 1))
          pen.moveTo(p.x + (q.x - p.x) * gap, p.y + (q.y - p.y) * gap)
          pen.lineTo(q.x - (q.x - p.x) * gap, q.y - (q.y - p.y) * gap)
        }
      }
      pen.strokeStyle = `rgba(150,178,220,${(above ? 0.34 : 0.13) * dusk})`
      pen.lineWidth = 0.9
      pen.stroke()
    }
  }

  const { Sun: sun } = sky.bodies
  const marks = [] // for clicks: { name, x, y }

  // The boundaries of the houses, and their numbers on the side of the ecliptic where the signs are not.
  if (houses) {
    for (const { number, points } of houses) drawAcross(pen, view, points, VIOLET, number % 3 === 1 ? [0.85, 0.4] : [0.55, 0.26], number % 3 === 1 ? 1.4 : 1)
    houses.forEach(({ number, cusp }, i) => {
      const wide = ((houses[(i + 1) % 12].cusp - cusp) % 360 + 360) % 360
      const [low, high] = [-1, 1].map(side => onEcliptic(sky.ecliptic, cusp + wide / 2, side * Math.min(9, field * 0.08)))
      const spot = toScreen(view, low).y > toScreen(view, high).y ? high : low
      const at = toScreen(view, spot)
      if (!inside(at)) return
      write(String(number), at.x, at.y, `rgba(${VIOLET},${spot[2] > 0 ? 0.95 : 0.5})`, 20)
      room.take([at.x - 13, at.y - 11, 26, 22])
    })
  }

  if (show.zodiac) {
    drawAcross(pen, view, [...Array(181)].map((_, i) => onEcliptic(sky.ecliptic, i * 2)), GOLD, [0.7, 0.2], 1)
    ZODIAC_META.forEach(({ name }, i) => {
      const [from, to] = [-1.6, 1.6].map(latitude => onEcliptic(sky.ecliptic, shift + i * 30, latitude))
      drawLine(pen, view, [from, to], `rgba(${GOLD},${from[2] > 0 ? 0.8 : 0.3})`, 1.2)
      // The signs stand on the side of the ecliptic that is nearer to the horizon.
      const [low, high] = [-6.5, 6.5].map(latitude => onEcliptic(sky.ecliptic, shift + i * 30 + 15, latitude))
      const spot = field > 30 ? (toScreen(view, low).y > toScreen(view, high).y ? low : high) : onEcliptic(sky.ecliptic, shift + i * 30 + 15, -0.06 * field)
      const at = toScreen(view, spot)
      if (!inside(at)) return
      drawGlyph(pen, name, at.x, at.y, 19, `rgba(${GOLD},${spot[2] > 0 ? 0.72 : 0.26})`)
      room.take([at.x - 9, at.y - 9, 18, 18])
    })
  }
  if (show.zodiac || houses) {
    for (const [name, longitude] of Object.entries(sky.angles)) {
      const v = onEcliptic(sky.ecliptic, longitude)
      const at = toScreen(view, v)
      if (!inside(at)) continue
      pen.beginPath()
      pen.arc(at.x, at.y, 2.4, 0, 2 * Math.PI)
      pen.fillStyle = `rgb(${GOLD})`
      pen.fill()
      const box = room.find([[at.x - 34, at.y - 21, 28, 14], [at.x + 7, at.y - 21, 28, 14], [at.x + 7, at.y + 6, 28, 14], [at.x - 34, at.y + 6, 28, 14]])
      if (box) write(name, box[0] + 14, box[1] + 7, `rgba(${GOLD},0.95)`)
    }
  }

  // The way of the chosen body across the sky in this day, with a dot for every hour.
  if (path) {
    drawLine(pen, view, path.points.map(point => point.v), 'rgba(226,232,240,0.3)', 1, [2, 5])
    for (const { v, hour } of path.points) {
      if (hour === null) continue
      const at = toScreen(view, v)
      if (!inside(at)) continue
      pen.beginPath()
      pen.arc(at.x, at.y, hour % 3 ? 1.1 : 1.9, 0, 2 * Math.PI)
      pen.fillStyle = `rgba(226,232,240,${v[2] > 0 ? 0.75 : 0.3})`
      pen.fill()
      if (hour % 3 === 0 && v[2] > 0) {
        const box = room.find([[at.x - 18, at.y - 19, 36, 13]])
        if (box) write(`${String(hour).padStart(2, '0')}:00`, at.x, at.y - 12, 'rgba(200,212,230,0.8)', 10)
      }
    }
  }

  for (const comet of sky.comets) {
    const at = toScreen(view, comet.direction)
    if (!inside(at, 80)) continue
    // The tail points away from the Sun. Its length is only a likeness.
    const ahead = toScreen(view, comet.direction.map((value, i) => value + (value - sun.direction[i]) * 0.02))
    const [dx, dy] = [ahead.x - at.x, ahead.y - at.y]
    const length = Math.hypot(dx, dy) || 1
    const long = (150 - 18 * Math.max(-2, comet.magnitude ?? 3)) * Math.sqrt(FIELD / Math.max(field, 25))
    const strength = (comet.direction[2] > 0 ? 1 : 0.35) * Math.max(0.35, light.dark)
    pen.save()
    pen.translate(at.x, at.y)
    pen.rotate(Math.atan2(dy / length, dx / length))
    const tail = pen.createLinearGradient(0, 0, long, 0)
    tail.addColorStop(0, `rgba(190,255,232,${0.6 * strength})`)
    tail.addColorStop(0.35, `rgba(170,225,235,${0.2 * strength})`)
    tail.addColorStop(1, 'rgba(160,200,255,0)')
    pen.fillStyle = tail
    pen.beginPath()
    pen.moveTo(0, -2.5)
    pen.quadraticCurveTo(long * 0.5, -long * 0.045, long, -long * 0.13)
    pen.lineTo(long, long * 0.13)
    pen.quadraticCurveTo(long * 0.5, long * 0.045, 0, 2.5)
    pen.fill()
    const head = pen.createRadialGradient(0, 0, 0, 0, 0, 11)
    head.addColorStop(0, `rgba(245,255,250,${strength})`)
    head.addColorStop(0.25, `rgba(170,255,222,${0.6 * strength})`)
    head.addColorStop(1, 'rgba(120,230,200,0)')
    pen.fillStyle = head
    pen.beginPath()
    pen.arc(0, 0, 11, 0, 2 * Math.PI)
    pen.fill()
    pen.restore()
    write(comet.name, at.x, at.y + 19, `rgba(170,255,222,${0.9 * strength})`)
    room.take([at.x - 40, at.y - 10, 80, 38])
  }

  // Lines do not cross the Sun and the Moon.
  pen.globalCompositeOperation = 'destination-out'
  for (const { x, y, radius, depth } of [discs.sun, discs.moon]) {
    if (!inside({ x, y, depth }, radius)) continue
    pen.beginPath()
    pen.arc(x, y, radius, 0, 2 * Math.PI)
    pen.fill()
  }
  pen.globalCompositeOperation = 'source-over'

  for (const { name, x, y, depth, radius, above } of placed) {
    if (!inside({ x, y, depth }, radius)) continue
    marks.push({ name, x, y, reach: Math.max(20, radius) })
    const color = name === chosen ? '#fff' : brightPlanet(name, PLANET_META[name].color, Math.max(0.55, brightness))
    pen.globalAlpha = above ? 1 : 0.5
    pen.font = `11px ${FONT}`
    const wide = 21 + pen.measureText(name).width
    const box = room.find([
      [x + radius + 5, y - 10, wide, 20], [x - radius - 5 - wide, y - 10, wide, 20],
      [x - wide / 2, y - radius - 25, wide, 20], [x - wide / 2, y + radius + 5, wide, 20],
      [x + radius + 2, y - 27, wide, 20], [x + radius + 2, y + 9, wide, 20], [x - radius - 2 - wide, y - 27, wide, 20], [x - radius - 2 - wide, y + 9, wide, 20],
    ])
    if (box) {
      drawGlyph(pen, name, box[0] + 8, box[1] + 10, 17, color)
      write(name, box[0] + 20, box[1] + 10.5, name === chosen ? '#fff' : 'rgb(222,230,242)', 11, 'left')
      marks.push({ name, x: box[0] + wide / 2, y: box[1] + 10, reach: 16 })
    }
    if (name === 'Moon' && sky.moonLit < 0.06 && sky.hidden < 0.01) {
      // A new moon is lost in the light, so a thin circle shows where it is.
      pen.beginPath()
      pen.arc(x, y, radius, 0, 2 * Math.PI)
      pen.strokeStyle = 'rgba(226,232,240,0.5)'
      pen.lineWidth = 0.8
      pen.stroke()
    }
    if (name === chosen && radius < 30) {
      pen.beginPath()
      pen.arc(x, y, radius + 6, 0, 2 * Math.PI)
      pen.strokeStyle = 'rgba(255,255,255,0.65)'
      pen.lineWidth = 1
      pen.stroke()
    }
    pen.globalAlpha = 1
  }

  const faintest = Math.min(light.limit - 1, 1.75 + 1.6 * Math.log2(FIELD / field))
  for (const [index, name] of FIGURES.names) {
    if (stars.magnitudes[index] > faintest) continue
    const v = stars.direction(index)
    if (v[2] < 0) continue
    const at = toScreen(view, v)
    if (!inside(at)) continue
    marks.push({ star: index, name, x: at.x, y: at.y, reach: 14 })
    pen.font = `10px ${FONT}`
    const wide = pen.measureText(name).width
    const box = room.find([[at.x + 8, at.y - 6, wide, 12], [at.x - 8 - wide, at.y - 6, wide, 12]])
    if (box) write(name, box[0], box[1] + 6.5, 'rgba(190,204,226,0.72)', 10, 'left')
  }

  if (show.figures && light.dark > 0.4) {
    for (const { name, centre } of FIGURES.constellations) {
      const v = turn(sky.stars, centre)
      const at = toScreen(view, v)
      if (v[2] < 0.03 || !inside(at)) continue
      const text = name.toUpperCase().split('').join('\u200a')
      pen.font = `9px ${FONT}`
      const wide = pen.measureText(text).width
      const box = room.find([[at.x - wide / 2, at.y - 6, wide, 12], [at.x - wide / 2, at.y + 10, wide, 12]])
      if (box) write(text, at.x, box[1] + 6, `rgba(140,166,208,${0.62 * light.dark})`, 9)
    }
  }
  return marks
}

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

function describe({ day, sky, houses, chosen, place, clock, zodiac, start, next, stars }) {
  const v = chosen.star === undefined ? sky.bodies[chosen.name].direction : stars.direction(chosen.star)
  const height = Math.round(heightOf(v))
  const lines = [`${height === 0 ? 'On the horizon' : `${Math.abs(height)}° ${height > 0 ? 'above' : 'below'} the horizon`} · ${windOf(azimuthOf(v))}`]
  if (chosen.star !== undefined) return ['Star', ...lines]
  const longitude = longitudeOf(sky, chosen.name, zodiac === 'tropical' ? 0 : day.ayanamsha)
  const [whole, minutes] = [Math.floor(longitude % 30), Math.floor(longitude % 1 * 60)]
  lines.unshift(`${ZODIAC_META[Math.floor(longitude / 30)].name} ${whole}°${String(minutes).padStart(2, '0')}′${houses ? ` · house ${houseAt(houses, longitude + (zodiac === 'tropical' ? 0 : day.ayanamsha))}` : ''}`)
  const found = crossings(day, place, chosen.name, start, next).map(({ rises, instant }) => `${rises ? 'rises' : 'sets'} ${clockOf(localTime(instant, clock))}`)
  const text = found.length ? found.join(' · ') : v[2] > 0 ? 'does not set this day' : 'does not rise this day'
  lines.push(text[0].toUpperCase() + text.slice(1))
  if (chosen.name === 'Moon') lines.push(`${Math.round(sky.moonLit * 100)}% lit`)
  if (chosen.name === 'Sun' && sky.hidden > 0.001) lines.push(`${sky.hidden > 0.9995 ? 'All' : `${Math.min(99, Math.round(sky.hidden * 100))}%`} of it is behind the Moon`)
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
 * `load(from)` gets the day that begins at that instant, see real_sky.py. `clock` is the clock of the place.
 */
export default function RealSkyWindow({ instant: chartInstant, place, clock, zodiac, houseSystem, brightness, load, onPick, onClose }) {
  const dialog = useRef(null)
  const frame = useRef(null) // the box with the two canvases
  const camera = useRef(null) // { azimuth, height, field }, and `to`, where it glides
  const marks = useRef([])
  const [instant, setInstant] = useState(chartInstant)
  const [playing, setPlaying] = useState(false)
  const [chosen, setChosen] = useState(null) // { name, star }
  const [show, setShow] = useState({ figures: true, zodiac: true, houses: false, daylight: true })
  const [system, setSystem] = useState(houseSystem)
  const [painter, setPainter] = useState(null) // { painter, stars, over }
  const [broken, setBroken] = useState('')
  const { day, start, next, failed, prepare, retry } = useDays(load, clock, instant)
  const shownDay = useRef(null)
  if (day) shownDay.current = day

  const shift = zodiac === 'tropical' ? 0 : day?.ayanamsha
  const housesOf = (sky, by) => housesInSky(system, place.latitude, sky.angles, by, (longitude, latitude) => onEcliptic(sky.ecliptic, longitude, latitude))
  const path = useMemo(() => {
    if (!day || !chosen || chosen.star !== undefined) return null
    const points = []
    for (let at = start; at <= next; at += HOUR / 3) points.push({ v: bodyAt(day, at, place, chosen.name).direction, hour: (at - start) % HOUR ? null : Math.round(localTime(at, clock) / HOUR) % 24 })
    return { points }
  }, [day, chosen, start, next])

  // The picture is drawn in every frame from what is here now.
  const now = useRef({})
  now.current = { ...now.current, instant, day: day || shownDay.current, chosen, show, brightness, shift: shift ?? now.current.shift, housesOf, path, playing, start, next }

  useEffect(() => {
    dialog.current.showModal()
  }, [])

  useEffect(() => {
    let closed = false
    let made = null
    const [canvas, over] = ['canvas', 'canvas'].map(tag => document.createElement(tag))
    for (const item of [canvas, over]) item.className = 'absolute inset-0 w-full h-full'
    frame.current.replaceChildren(canvas, over)
    fetch(starsFile).then(response => response.ok ? response.arrayBuffer() : Promise.reject(new Error('Stars not found'))).then(buffer => {
      if (closed) return
      const stars = readStars(buffer)
      try {
        made = createPainter(canvas, stars)
      } catch (err) {
        console.error(err)
        return setBroken('This browser cannot draw the sky. Try another one, or update it.')
      }
      canvas.addEventListener('webglcontextlost', () => { if (!closed) setBroken('The picture was lost. Close the window and open it again.') })
      setPainter({ canvas, over, painter: made, stars })
    }).catch(() => { if (!closed) setBroken('Could not load the stars. Close the window and try again.') })
    return () => {
      closed = true
      made?.close()
    }
  }, [])

  const ready = Boolean(painter && now.current.day)
  useEffect(() => {
    if (!ready) return
    const { canvas, over, painter: brush, stars } = painter
    const pen = over.getContext('2d')
    const still = calm()
    let request
    let before = performance.now()
    let starsOf = null
    let places = null

    const step = time => {
      request = requestAnimationFrame(step)
      const passed = Math.min(100, time - before)
      before = time
      const state = now.current
      let at = state.instant
      if (state.playing) {
        at += passed / PLAY_TIME * 24 * HOUR
        state.instant = at
        setInstant(at)
      }
      const { day: shown } = state
      if (at < shown.start - HOUR || at > shown.start + 26 * HOUR) return // the next day is on its way
      if (starsOf !== shown) {
        starsOf = shown
        places = starsInYear(stars, shown.years_from_2000)
        brush.setStars(places)
        brush.setMagnitudes(shown.magnitudes)
      }
      const box = frame.current.getBoundingClientRect()
      const ratio = Math.min(2, window.devicePixelRatio || 1)
      const [width, tall] = [Math.round(box.width), Math.round(box.height)]
      if (!width || !tall) return
      for (const item of [canvas, over]) {
        if (item.width !== Math.round(width * ratio) || item.height !== Math.round(tall * ratio)) {
          item.width = Math.round(width * ratio)
          item.height = Math.round(tall * ratio)
        }
      }
      const sky = skyAt(shown, at, place)
      const look = camera.current ||= firstLook(sky, place.latitude, width, tall)
      if (look.to) {
        const part = still ? 1 : 1 - Math.exp(-passed / 160)
        look.azimuth += nearTurn(look.azimuth, look.to.azimuth) * part
        look.height += (look.to.height - look.height) * part
        look.field += (look.to.field - look.field) * part
        if (Math.abs(nearTurn(look.azimuth, look.to.azimuth)) + Math.abs(look.to.height - look.height) < 0.05) delete look.to
      }
      const view = viewOf(look, width, tall)
      const light = lightOf(sky, state.show.daylight)
      const discs = discsOf(view, sky, LEAST_DISC)
      brush.paint({ view, sky, discs, light, daylight: state.show.daylight, ratio, field: look.field, time: still ? 0 : time / 1000 % 1000 })
      pen.setTransform(ratio, 0, 0, ratio, 0, 0)
      const direction = index => turn(sky.stars, [places[index * 3], places[index * 3 + 1], places[index * 3 + 2]])
      now.current.direction = direction
      marks.current = drawOver(pen, {
        view, sky, discs, light, stars: { direction, magnitudes: stars.magnitudes }, shift: state.shift,
        houses: state.show.houses ? state.housesOf(sky, state.shift) : null, chosen: state.chosen?.star === undefined ? state.chosen?.name : null,
        path: state.path, show: state.show, brightness: state.brightness, field: look.field,
      })
      now.current.view = view
    }
    request = requestAnimationFrame(step)
    return () => cancelAnimationFrame(request)
  }, [ready, painter])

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

  function lookBy(right, up) {
    const look = camera.current
    if (!look) return
    delete look.to
    look.azimuth = (look.azimuth + right + 360) % 360
    look.height = clampHeight(look.height + up)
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
      const { view } = now.current
      if (!finger || !view) return
      const other = [...fingers.current].find(([id]) => id !== event.pointerId)?.[1]
      const [dx, dy] = [event.clientX - finger.x, event.clientY - finger.y]
      moved.current += Math.hypot(dx, dy)
      if (other) {
        const apart = point => Math.max(20, Math.hypot(point.x - other.x, point.y - other.y))
        zoom(apart(finger) / apart({ x: event.clientX, y: event.clientY }))
        moved.current += 10
      }
      // What is under the finger stays there. High up, a small step is a wide turn.
      const degrees = 180 / Math.PI * 2 / (2 * view.scale) * (other ? 0.5 : 1) * 2
      lookBy(-dx * degrees / Math.max(0.25, Math.cos(camera.current.height * Math.PI / 180)), dy * degrees)
      Object.assign(finger, { x: event.clientX, y: event.clientY })
    },
    onPointerUp: event => {
      if (moved.current > 6 || fingers.current.size > 1) return
      const box = frame.current.getBoundingClientRect()
      const [x, y] = [event.clientX - box.left, event.clientY - box.top]
      const near = marks.current.map(mark => ({ ...mark, away: Math.hypot(mark.x - x, mark.y - y) })).filter(mark => mark.away < mark.reach).sort((a, b) => a.away - b.away)[0]
      setChosen(near ? { name: near.name, star: near.star } : null)
    },
    onLostPointerCapture: event => fingers.current.delete(event.pointerId),
    onKeyDown: event => {
      const step = camera.current ? camera.current.field / 12 : 0
      const by = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] }[event.key]
      if (by) lookBy(...by)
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
  const description = day && sky && chosen && (chosen.star === undefined || now.current.direction)
    ? describe({ day, sky, houses: show.houses ? housesOf(sky, shift) : null, chosen, place, clock, zodiac, start, next, stars: now.current }) : null
  const uncertain = clockError(local) >= 0.4
  const goTo = value => { setPlaying(false); setInstant(value) }
  const isMoved = Math.abs(instant - chartInstant) >= 30000

  return (
    <dialog ref={dialog} aria-label="Real sky" onClose={onClose} style={{ ...neutralPart(brightness), width: '100vw', height: '100dvh' }}
      className="m-0 p-0 max-w-none max-h-none border-0 bg-[#03070d] text-slate-100 overflow-hidden">
      <div ref={frame} {...pointer} tabIndex={0} role="img" aria-label={`The sky above ${name}, ${dateName(local)}, ${time}. Drag to look around.`}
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
        {broken || (failed ? <>Could not load the sky of this day.<button type="button" onClick={retry} className="pointer-events-auto underline underline-offset-2 hover:text-white">Try again</button></> : 'Calculating…')}
      </div>}

      <div className="absolute bottom-0 inset-x-0 px-3 sm:px-6 pt-12 pb-3 sm:pb-5 pointer-events-none" style={{ background: 'linear-gradient(to top, rgba(3,7,13,0.88) 45%, transparent)' }}>
        <div className="mx-auto max-w-[1000px] pointer-events-auto">
          <div role="group" aria-label="Find in the sky" className="flex justify-center gap-0.5 sm:gap-2">
            {SKY_BODIES.map(body => {
              const above = sky && sky.bodies[body].direction[2] > 0
              const label = `${body}, ${above ? 'above' : 'below'} the horizon`
              return (
                <button key={body} type="button" onClick={() => find(body)} aria-label={`Find ${label}`} title={label} aria-pressed={chosen?.name === body && chosen.star === undefined}
                  className={'w-8 h-8 sm:w-9 sm:h-9 flex items-center justify-center rounded-full hover:bg-white/10 aria-pressed:bg-white/15 ' + (above ? '' : 'opacity-40')}>
                  <AstroGlyph name={body} size={19} color="#e2e8f0"/>
                </button>
              )
            })}
          </div>
          <div className="mt-1 flex items-center gap-1 sm:gap-2">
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
            <span className="w-11 text-right text-[14px] tabular-nums">{time}</span>
          </div>
          <div className="mt-1 flex flex-wrap items-center justify-center gap-x-5">
            <Switch on={show.figures} onChange={on => setShow({ ...show, figures: on })}>Constellations</Switch>
            <Switch on={show.zodiac} onChange={on => setShow({ ...show, zodiac: on })}>Zodiac</Switch>
            <span className="flex items-center gap-2">
              <Switch on={show.houses} onChange={on => setShow({ ...show, houses: on })}>Houses</Switch>
              {show.houses && <select value={system} onChange={event => setSystem(event.target.value)} aria-label="House system" className="bg-[#091321] border border-white/15 rounded px-1.5 py-1 text-[11px] text-slate-100">
                {HOUSE_SYSTEMS.map(({ value, label }) => <option key={value} value={value} disabled={failsNearPoles(value, place.latitude)}>{label}</option>)}
              </select>}
            </span>
            <Switch on={show.daylight} onChange={on => setShow({ ...show, daylight: on })}>Daylight</Switch>
            <button type="button" disabled={!isMoved} onClick={() => { onPick(Math.round(instant / 60000) * 60000); dialog.current.close() }}
              className="py-1.5 text-[11px] text-slate-200 underline underline-offset-2 hover:text-white disabled:opacity-40">Chart for this moment</button>
            <span className="text-[10px] text-slate-500">Stars: <a href="https://www.astronexus.com/projects/hyg" target="_blank" rel="noreferrer" className="underline underline-offset-2 hover:text-slate-200">HYG</a>, CC BY-SA 4.0</span>
          </div>
        </div>
      </div>
    </dialog>
  )
}

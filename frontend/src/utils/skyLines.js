import GLYPHS from '../data/astro_glyphs.json'
import FIGURES from '../data/sky_figures.json'
import { CANVAS_FONT, t } from '../i18n'
import { brightPlanet } from './brightness'
import { PLANET_META, ZODIAC_META } from './planets'
import { SKY_BODIES, azimuthOf, heightOf, onEcliptic, toScreen, towards, turn, viewOf } from './realSky'

export const FIELD = 110 // degrees across the longer side, at first
const VIOLET = '190,168,255'
const GOLD = '255,211,107'
const WINDS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']
const SHAPES = Object.fromEntries(Object.entries(GLYPHS).map(([name, path]) => [name, new Path2D(path)]))

export const nearTurn = (from, to) => (to - from + 540) % 360 - 180
export const clampHeight = value => Math.max(-60, Math.min(89, value))

// How much it matters that a body is in view.
const WEIGHTS = { Sun: 3, Moon: 3, Uranus: 0.3, Neptune: 0.2, Pluto: 0 }

/**
 * Where to look first: to the side on which most stands above the horizon, or to where planets culminate.
 * `controls`: pixels at the bottom that are covered. `worthAt(azimuth)` tells how much is well in view on a side.
 */
export function firstLook(sky, latitude, width, tall, controls) {
  const wide = width > tall
  const up = [...SKY_BODIES.map(name => ({ v: sky.bodies[name].direction, weight: WEIGHTS[name] ?? 1 })), ...sky.comets.map(comet => ({ v: comet.direction, weight: 4 }))].filter(({ v }) => v[2] > 0.03)
  const usual = latitude < 0 ? 0 : 180
  const reach = wide ? 44 : 24 // degrees to each side that are well in view
  const inView = azimuth => up.map(({ v, weight }) => ({ v, share: weight * Math.max(0, 1 - (nearTurn(azimuth, azimuthOf(v)) / reach) ** 4) }))
  const worthAt = azimuth => inView(azimuth).reduce((sum, { share }) => sum + share, 0)
  let best = { azimuth: usual, worth: 0.5 }
  for (let azimuth = 0; azimuth < 360; azimuth += 3) {
    const worth = worthAt(azimuth)
    if (worth > best.worth + 0.01) best = { azimuth, worth }
  }
  const mean = inView(best.azimuth).reduce((sum, { v, share }) => sum + share * heightOf(v), 0) / best.worth
  const height = wide ? Math.max(23, Math.min(48, mean * 0.8)) : Math.max(30, Math.min(50, mean))
  // The horizon stays above the controls, unless what is to be seen stands high.
  const { scale } = viewOf({ azimuth: 0, height: 0, field: FIELD }, width, tall)
  const lowest = 2 * Math.atan(Math.max(0, tall / 2 - controls) / scale) * 180 / Math.PI
  return { azimuth: best.azimuth, height: Math.max(mean - 22, Math.min(height, lowest)), field: FIELD, worth: best.worth, worthAt }
}

/** Where to look to see one direction well: it stands a little off the middle, on the side away from the horizon, so that the ground is seen too. */
export function lookAt(v) {
  const height = heightOf(v)
  const part = Math.max(-1, Math.min(1, height / 40))
  return { azimuth: azimuthOf(v), height: clampHeight(height - 16 * part + 8 * (1 - Math.abs(part))), field: FIELD }
}

/** Turns `look` ({ azimuth, height }) by degrees to the right and up. */
export function lookBy(look, right, up) {
  delete look.to
  look.azimuth = (look.azimuth + right + 360) % 360
  look.height = clampHeight(look.height + up)
}

/** Turns `look` so that what is under the finger stays there. High up, a small step is a wide turn. */
export function dragSky(look, view, dx, dy, part = 1) {
  const degrees = 360 / Math.PI / view.scale * part
  lookBy(look, -dx * degrees / Math.max(0.25, Math.cos(look.height * Math.PI / 180)), dy * degrees)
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

/**
 * Lines, symbols and words over the painted sky. In a `small` picture the bodies have only their symbols, and stars and constellations no names.
 * A `bare` one has only the horizon.
 * `pointed` ({ name, at, v, chosen }, `at` only for stars) are marked with a ring and a name, also by day and below the horizon, where the star itself is not to be seen.
 * Returns what can be clicked: { name, star, at, x, y, reach }.
 */
export function drawOver(pen, { view, sky, discs, light, stars, shift, houses, chosen, pointed = [], path, show, brightness, field, small, bare }) {
  const { width, tall } = view
  pen.clearRect(0, 0, width, tall)
  const room = makeRoom()
  const inside = ({ x, y, depth }, margin = 0) => depth > -0.5 && x > -margin && x < width + margin && y > -margin && y < tall + margin
  const write = (text, x, y, color, size = 11, align = 'center') => {
    pen.font = `${size}px ${CANVAS_FONT}`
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

  // Nothing else is written where these are.
  const rings = bare ? [] : pointed.map(({ name, at: place, v, chosen: isChosen }) => {
    const known = placed.find(mark => mark.name === name)
    const at = known || toScreen(view, v)
    const reach = (known && known.radius > 6 ? known.radius : 5) + 6
    if (!inside(at, reach)) return null
    room.take([at.x - reach, at.y - reach, 2 * reach, 2 * reach])
    pen.font = `${isChosen ? 12 : 11}px ${CANVAS_FONT}`
    const wide = pen.measureText(t(name)).width
    const places = [[at.x + reach + 5, at.y - 8, wide, 16], [at.x - reach - 5 - wide, at.y - 8, wide, 16], [at.x - wide / 2, at.y - reach - 20, wide, 16], [at.x - wide / 2, at.y + reach + 4, wide, 16]]
    const fitting = places.filter(([x, y]) => x > 3 && x + wide < width - 3 && y > 3 && y < tall - 18)
    // A large picture has the names of all planets anyway.
    return { name, place, isChosen, x: at.x, y: at.y, reach, box: small || place ? room.find(fitting.length ? fitting : places) : null }
  }).filter(Boolean)

  // The horizon, with the directions of the compass.
  drawLine(pen, view, Array.from({ length: 181 }, (_, i) => towards(i * 2, 0)), 'rgba(200,214,235,0.34)', 1)
  if (bare) return []
  WINDS.forEach((name, i) => {
    const [at, below] = [toScreen(view, towards(i * 45, 0)), toScreen(view, towards(i * 45, -0.4))]
    if (!inside(at, -10)) return
    const length = Math.hypot(below.x - at.x, below.y - at.y) || 1
    const [x, y] = [(below.x - at.x) / length, (below.y - at.y) / length]
    pen.beginPath()
    pen.moveTo(at.x, at.y)
    pen.lineTo(at.x + x * 6, at.y + y * 6)
    pen.strokeStyle = 'rgba(200,214,235,0.6)'
    pen.lineWidth = 1
    pen.stroke()
    write(t(`${name}@wind`), at.x + x * 17, at.y + y * 17, i % 2 ? 'rgba(170,184,205,0.6)' : 'rgba(226,232,240,0.95)', i % 2 ? 10 : 13)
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
      const [low, high] = [-1, 1].map(side => onEcliptic(sky.ecliptic, cusp + wide / 2, side * (small ? 12 : Math.min(9, field * 0.08))))
      const spot = toScreen(view, low).y > toScreen(view, high).y ? high : low
      const at = toScreen(view, spot)
      if (!inside(at)) return
      write(String(number), at.x, at.y, `rgba(${VIOLET},${spot[2] > 0 ? 0.95 : 0.5})`, small ? 13 : 20)
      room.take([at.x - 13, at.y - 11, 26, 22])
    })
  }

  if (show.zodiac) {
    drawAcross(pen, view, [...Array(181)].map((_, i) => onEcliptic(sky.ecliptic, i * 2)), GOLD, [0.7, 0.2], 1)
    ZODIAC_META.forEach(({ name }, i) => {
      const [from, to] = [-1.6, 1.6].map(latitude => onEcliptic(sky.ecliptic, shift + i * 30, latitude))
      drawLine(pen, view, [from, to], `rgba(${GOLD},${from[2] > 0 ? 0.8 : 0.3})`, 1.2)
      // The signs stand on the side of the ecliptic that is nearer to the horizon.
      const [low, high] = [-1, 1].map(side => side * (small ? 8.5 : 6.5)).map(latitude => onEcliptic(sky.ecliptic, shift + i * 30 + 15, latitude))
      const spot = field > 30 ? (toScreen(view, low).y > toScreen(view, high).y ? low : high) : onEcliptic(sky.ecliptic, shift + i * 30 + 15, -0.06 * field)
      const at = toScreen(view, spot)
      if (!inside(at)) return
      drawGlyph(pen, name, at.x, at.y, small ? 13 : 19, `rgba(${GOLD},${spot[2] > 0 ? 0.72 : 0.26})`)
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
      if (box) write(t(name), box[0] + 14, box[1] + 7, `rgba(${GOLD},0.95)`)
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
    write(t(comet.name), at.x, at.y + 19, `rgba(170,255,222,${0.9 * strength})`)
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
    pen.font = `11px ${CANVAS_FONT}`
    const wide = small ? 16 : 21 + pen.measureText(t(name)).width
    const box = room.find([
      [x + radius + 5, y - 10, wide, 20], [x - radius - 5 - wide, y - 10, wide, 20],
      [x - wide / 2, y - radius - 25, wide, 20], [x - wide / 2, y + radius + 5, wide, 20],
      [x + radius + 2, y - 27, wide, 20], [x + radius + 2, y + 9, wide, 20], [x - radius - 2 - wide, y - 27, wide, 20], [x - radius - 2 - wide, y + 9, wide, 20],
    ])
    if (box) {
      drawGlyph(pen, name, box[0] + 8, box[1] + 10, small ? 14 : 17, color)
      if (!small) write(t(name), box[0] + 20, box[1] + 10.5, name === chosen ? '#fff' : 'rgb(222,230,242)', 11, 'left')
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
    if (name === chosen && radius < 30 && !rings.some(ring => ring.name === name)) {
      pen.beginPath()
      pen.arc(x, y, radius + 6, 0, 2 * Math.PI)
      pen.strokeStyle = 'rgba(255,255,255,0.65)'
      pen.lineWidth = 1
      pen.stroke()
    }
    pen.globalAlpha = 1
  }

  for (const { name, place, isChosen, x, y, reach, box } of rings) {
    if (place) {
      marks.push({ name, at: place, x, y, reach: 16 })
      pen.beginPath()
      pen.arc(x, y, 1.8, 0, 2 * Math.PI)
      pen.fillStyle = '#fff'
      pen.fill()
    }
    pen.beginPath()
    pen.arc(x, y, reach, 0, 2 * Math.PI)
    pen.strokeStyle = `rgba(${GOLD},${isChosen ? 0.95 : 0.5})`
    pen.lineWidth = isChosen ? 1.6 : 1
    pen.stroke()
    if (box) write(t(name), box[0], box[1] + 8.5, isChosen ? '#fff' : 'rgba(226,232,240,0.85)', isChosen ? 12 : 11, 'left')
  }

  if (small) return marks

  const faintest = Math.min(light.limit - 1, 1.75 + 1.6 * Math.log2(FIELD / field))
  for (const [index, name] of FIGURES.names) {
    if (stars.magnitudes[index] > faintest) continue
    const v = stars.direction(index)
    if (v[2] < 0) continue
    const at = toScreen(view, v)
    if (!inside(at)) continue
    marks.push({ star: index, name, x: at.x, y: at.y, reach: 14 })
    if (rings.some(ring => ring.place && Math.hypot(ring.x - at.x, ring.y - at.y) < 6)) continue
    pen.font = `10px ${CANVAS_FONT}`
    const wide = pen.measureText(t(name)).width
    const box = room.find([[at.x + 8, at.y - 6, wide, 12], [at.x - 8 - wide, at.y - 6, wide, 12]])
    if (box) write(t(name), box[0], box[1] + 6.5, 'rgba(190,204,226,0.72)', 10, 'left')
  }

  if (show.figures && light.dark > 0.4) {
    for (const { name, centre } of FIGURES.constellations) {
      const v = turn(sky.stars, centre)
      const at = toScreen(view, v)
      if (v[2] < 0.03 || !inside(at)) continue
      const text = t(name).toUpperCase().split('').join('\u200a')
      pen.font = `9px ${CANVAS_FONT}`
      const wide = pen.measureText(text).width
      const box = room.find([[at.x - wide / 2, at.y - 6, wide, 12], [at.x - wide / 2, at.y + 10, wide, 12]])
      if (box) write(text, at.x, box[1] + 6, `rgba(140,166,208,${0.62 * light.dark})`, 9)
    }
  }
  return marks
}

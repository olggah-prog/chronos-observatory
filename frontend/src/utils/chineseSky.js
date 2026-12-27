// The Chinese star map: the north pole in the middle, and distances from it kept true, as on the map cut in stone in Suzhou in 1247.
// Everything is drawn anew from data: the constellations of Chen Zhuo (tools/build_chinese_sky.py) and the places from chinese_sky.py.

import GLYPHS from '../data/astro_glyphs.json'
import SKY from '../data/chinese_sky.json'
import { brightComet, brightPlanet } from './brightness'
import { PLANET_META } from './planets'
import { turn, unit } from './realSky'

const RAD = Math.PI / 180
const DAY = 86400000
const EDGE = 152 // degrees from the pole to the rim: the farthest stars of the old constellations are inside
const RIM = 0.062 // width of the ring with the mansions, as a part of the radius
const TOP_MANSION = 11 // Xu stands for the north, and is at the top as in Suzhou
const GOLD = '214,172,108'
const PALE = '240,222,190'
const FONT = '"Songti TC", "Songti SC", STSong, "Noto Serif CJK TC", "Noto Serif TC", "AR PL UMing TW", PMingLiU, serif'
const LATIN = '"Share Tech Mono", ui-monospace, monospace'
const SHAPES = Object.fromEntries(Object.entries(GLYPHS).map(([name, path]) => [name, new Path2D(path)]))

/** The names that the seven luminaries have in the old books. */
export const LUMINARIES = {
  Sun: { chinese: '日', pinyin: 'Rì', meaning: 'Sun' },
  Moon: { chinese: '月', pinyin: 'Yuè', meaning: 'Moon' },
  Mercury: { chinese: '辰星', pinyin: 'Chénxīng', meaning: 'star of water' },
  Venus: { chinese: '太白', pinyin: 'Tàibái', meaning: 'Great White, star of metal' },
  Mars: { chinese: '熒惑', pinyin: 'Yínghuò', meaning: 'star of fire' },
  Jupiter: { chinese: '歲星', pinyin: 'Suìxīng', meaning: 'Year Star, star of wood' },
  Saturn: { chinese: '填星', pinyin: 'Zhènxīng', meaning: 'star of earth' },
}
const ENCLOSURES = { P: 'Purple Forbidden Enclosure 紫微垣', S: 'Supreme Palace Enclosure 太微垣', H: 'Heavenly Market Enclosure 天市垣' }

const norm = angle => ((angle % 360) + 360) % 360
const direction = ([ra, dec]) => [Math.cos(dec * RAD) * Math.cos(ra * RAD), Math.cos(dec * RAD) * Math.sin(ra * RAD), Math.sin(dec * RAD)]
const equatorial = v => [norm(Math.atan2(v[1], v[0]) / RAD), Math.asin(Math.max(-1, Math.min(1, v[2]))) / RAD]

/** The stars, the names and the Milky Way in the equator of the year, as [right ascension, declination]. */
export function skyOfYear(year) {
  const moved = year.years_from_2000 / 3600000
  const ofDate = place => equatorial(turn(year.from_j2000, direction(place)))
  const stars = SKY.stars.map(([ra, dec, east, north]) => ofDate([ra + east * moved / Math.cos(dec * RAD), dec + north * moved]))
  const figures = SKY.figures.map((figure, id) => {
    const members = [...new Set(figure.lines.flat())]
    const middle = unit([0, 1, 2].map(axis => members.reduce((sum, index) => sum + direction(stars[index])[axis], 0)))
    return { ...figure, id, members, middle: equatorial(middle) }
  })
  return { stars, figures, milkyWay: SKY.milky_way.map(ring => ring.map(ofDate)), mansions: year.mansions, obliquity: year.obliquity }
}

// By a curve through the four nearest days.
function between(places, position) {
  const first = Math.max(0, Math.min(places.length - 4, Math.floor(position) - 1))
  const near = places.slice(first, first + 4)
  const sum = [0, 0, 0]
  near.forEach((place, i) => {
    const weight = near.reduce((all, _, j) => i === j ? all : all * (position - first - j) / (i - j), 1)
    direction(place).forEach((value, axis) => { sum[axis] += weight * value })
  })
  return equatorial(unit(sum))
}

const dayOf = (year, instant) => (instant - year.start) / DAY
export const covers = (year, instant) => Boolean(year) && dayOf(year, instant) >= 0 && dayOf(year, instant) <= year.places.Sun.length - 1

/** The luminaries and comets at an instant: { name, place, comet }. */
export function bodiesAt(year, instant) {
  const day = dayOf(year, instant)
  return [
    ...Object.keys(LUMINARIES).map(name => ({ name, place: between(year.places[name], day) })),
    ...year.comets.filter(({ first_day: first, places }) => places.length >= 4 && day >= first && day <= first + places.length - 1)
      .map(({ name, first_day: first, places }) => ({ name, comet: true, place: between(places, day - first) })),
  ]
}

/** The way of a luminary or comet through the year. */
export const wayOf = (year, name) => (year.places[name] || year.comets.find(comet => comet.name === name)?.places || []).slice(0, 367)

/**
 * The angle by which the sky over the place is turned. Between whole days from the moment of the chart it goes on evenly, so that
 * the map shows the same hour of the clock on every day and does not whirl.
 */
export function siderealAt(year, instant, chartInstant, longitude) {
  const days = (instant - chartInstant) / DAY
  const whole = Math.floor(days)
  return norm(year.sidereal + 360.98564736629 * dayOf(year, chartInstant + whole * DAY) + 0.98564736629 * (days - whole) + longitude)
}

/** Degrees above the horizon. */
export function heightAt([ra, dec], sidereal, latitude) {
  return Math.asin(Math.sin(dec * RAD) * Math.sin(latitude * RAD) + Math.cos(dec * RAD) * Math.cos(latitude * RAD) * Math.cos((sidereal - ra) * RAD)) / RAD
}

/** In which mansion a place is, by its right ascension: { index, degrees }. */
export function mansionAt(mansions, ra) {
  let best = 0
  mansions.forEach((edge, i) => { if (norm(ra - edge) < norm(ra - mansions[best])) best = i })
  return { index: best, degrees: norm(ra - mansions[best]) }
}

/** What to say about a constellation: where it belongs. `names` are the mansions of the chart. */
export const areaOf = (figure, names) => ENCLOSURES[figure.area] || `Mansion ${names[figure.area - 1].pinyin} ${names[figure.area - 1].chinese}, ${names[figure.area - 1].meaning}`

/** Where the map is on the screen. `look` is { zoom, x, y }, the shift in pixels. */
export function mapView({ x, y, radius }, look, mansions) {
  const next = mansions[TOP_MANSION % 28]
  const start = mansions[TOP_MANSION - 1]
  return { x: x + look.x, y: y + look.y, radius: radius * look.zoom, zoom: look.zoom, top: start + norm(next - start) / 2 }
}

/** To the pixels. Right ascension grows with the clock, as it does for someone who looks up to the pole. */
export function toMap(view, [ra, dec]) {
  const r = (90 - dec) / EDGE * view.radius * (1 - RIM)
  const angle = (ra - view.top) * RAD
  return { x: view.x + r * Math.sin(angle), y: view.y - r * Math.cos(angle), r }
}

export function fromMap(view, x, y) {
  const [dx, dy] = [x - view.x, view.y - y]
  const part = Math.hypot(dx, dy) / view.radius
  return { part, isRim: part > 1 - RIM && part <= 1, ra: norm(Math.atan2(dx, dy) / RAD + view.top) }
}

/** The constellation with a star or a line near the point, or null. */
export function nearestFigure(view, { stars, figures }, x, y) {
  let best = { away: 12, id: null }
  for (const { id, lines } of figures) {
    for (const chain of lines) {
      const points = chain.map(index => toMap(view, stars[index]))
      points.forEach((a, i) => {
        const b = points[i + 1] || a
        const [dx, dy] = [b.x - a.x, b.y - a.y]
        const part = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1)))
        const away = Math.hypot(a.x + dx * part - x, a.y + dy * part - y)
        if (away < best.away) best = { away, id }
      })
    }
  }
  return best.id
}

function trace(pen, view, places, closed = false) {
  places.forEach((place, i) => {
    const at = toMap(view, place)
    if (i) pen.lineTo(at.x, at.y)
    else pen.moveTo(at.x, at.y)
  })
  if (closed) pen.closePath()
}

function inMap(pen, view, draw) {
  pen.save()
  pen.beginPath()
  pen.arc(view.x, view.y, view.radius * (1 - RIM), 0, 2 * Math.PI)
  pen.clip()
  draw()
  pen.restore()
}

const circle = (pen, view, dec) => {
  pen.beginPath()
  pen.arc(view.x, view.y, (90 - dec) / EDGE * view.radius * (1 - RIM), 0, 2 * Math.PI)
}

function makeRoom() {
  const taken = []
  return boxes => {
    const free = boxes.find(([x, y, w, h]) => !taken.some(([a, b, c, d]) => x < a + c && a < x + w && y < b + d && b < y + h))
    if (free) taken.push(free)
    return free
  }
}

/** All that stands still while the days go by. Returns where the names are, for clicks: { figure, box }. */
export function drawGround(pen, view, sky, { latitude, names, width, tall }) {
  pen.clearRect(0, 0, width, tall)
  const { stars, figures, milkyWay, mansions, obliquity } = sky
  const inner = view.radius * (1 - RIM)
  pen.beginPath()
  pen.arc(view.x, view.y, view.radius, 0, 2 * Math.PI)
  pen.fillStyle = '#15110c'
  pen.fill()
  const labels = []

  inMap(pen, view, () => {
    // The Milky Way, the River of Heaven.
    pen.beginPath()
    for (const ring of milkyWay) trace(pen, view, ring, true)
    pen.fillStyle = `rgba(${GOLD},0.075)`
    pen.fill('evenodd')
    pen.strokeStyle = `rgba(${GOLD},0.2)`
    pen.lineWidth = 0.7
    pen.stroke()

    // The stars inside the small circle never set in the place. The hours of the mansions begin at it.
    const never = 90 - Math.abs(latitude)
    const small = latitude > 0 ? Math.min(75, Math.max(35, never)) : 60
    pen.strokeStyle = `rgba(${GOLD},0.3)`
    pen.beginPath()
    for (const edge of mansions) {
      const [from, to] = [toMap(view, [edge, small]), toMap(view, [edge, 90 - EDGE])]
      pen.moveTo(from.x, from.y)
      pen.lineTo(to.x, to.y)
    }
    pen.stroke()
    pen.strokeStyle = `rgba(${GOLD},0.55)`
    pen.lineWidth = 0.9
    if (latitude > 5) {
      circle(pen, view, never)
      pen.stroke()
    }
    circle(pen, view, 0)
    pen.stroke()
    pen.beginPath()
    const tilt = obliquity * RAD
    trace(pen, view, Array.from({ length: 181 }, (_, i) => {
      const l = i * 2 * RAD
      return equatorial([Math.cos(l), Math.sin(l) * Math.cos(tilt), Math.sin(l) * Math.sin(tilt)])
    }))
    pen.strokeStyle = `rgba(${GOLD},0.8)`
    pen.stroke()

    pen.beginPath()
    for (const { lines } of figures) for (const chain of lines) trace(pen, view, chain.map(index => stars[index]))
    pen.strokeStyle = `rgba(${PALE},0.5)`
    pen.lineWidth = 0.8
    pen.lineJoin = 'round'
    pen.stroke()
    const grow = Math.min(1.7, 0.75 + view.radius / 1400)
    pen.fillStyle = `rgb(${PALE})`
    pen.beginPath()
    stars.forEach((star, index) => {
      const at = toMap(view, star)
      const size = Math.max(0.55, 1.75 - 0.25 * SKY.stars[index][4]) * grow
      pen.moveTo(at.x + size, at.y)
      pen.arc(at.x, at.y, size, 0, 2 * Math.PI)
    })
    pen.fill()

    // The more room, the more names: the constellations of the mansions first, then the largest.
    const room = makeRoom()
    const size = Math.min(15, 9.5 + view.zoom * 0.7)
    pen.font = `${size}px ${FONT}`
    pen.textAlign = 'center'
    pen.textBaseline = 'middle'
    const inOrder = [...figures].sort((a, b) => b.main - a.main || b.members.length - a.members.length)
    const many = view.zoom > 1.6 ? figures.length : Math.round(view.radius / 4.2)
    for (const figure of inOrder.slice(0, many)) {
      const spots = figure.members.map(index => toMap(view, stars[index]))
      const at = toMap(view, figure.middle)
      if (at.x < -100 || at.y < -100 || at.x > width + 100 || at.y > tall + 100) continue
      const wide = pen.measureText(figure.chinese).width + 3
      const [left, right] = [Math.min(...spots.map(s => s.x)), Math.max(...spots.map(s => s.x))]
      const [high, low] = [Math.min(...spots.map(s => s.y)), Math.max(...spots.map(s => s.y))]
      const [cx, cy] = [(left + right) / 2, (high + low) / 2]
      const box = room([
        [cx - wide / 2, low + 4, wide, size + 1], [cx - wide / 2, high - size - 5, wide, size + 1],
        [right + 4, cy - size / 2, wide, size + 1], [left - wide - 4, cy - size / 2, wide, size + 1],
      ])
      if (!box || Math.hypot(box[0] + wide / 2 - view.x, box[1] + size / 2 - view.y) > inner - wide / 2) continue
      labels.push({ figure: figure.id, box })
      pen.fillStyle = `rgba(${GOLD},${figure.main ? 1 : 0.72})`
      pen.fillText(figure.chinese, box[0] + wide / 2, box[1] + size / 2)
    }

    // The pole itself.
    pen.strokeStyle = `rgb(${PALE})`
    pen.lineWidth = 1
    pen.beginPath()
    pen.moveTo(view.x - 4, view.y)
    pen.lineTo(view.x + 4, view.y)
    pen.moveTo(view.x, view.y - 4)
    pen.lineTo(view.x, view.y + 4)
    pen.stroke()
  })

  for (const r of [view.radius, inner]) {
    pen.beginPath()
    pen.arc(view.x, view.y, r, 0, 2 * Math.PI)
    pen.strokeStyle = `rgba(${GOLD},0.9)`
    pen.lineWidth = 1
    pen.stroke()
  }
  mansions.forEach((_, i) => drawCell(pen, view, mansions, i, names, false))
  return labels
}

// One mansion on the rim. Those where a luminary stands are filled, as every other field is on the old map.
function drawCell(pen, view, mansions, i, names, full) {
  const wide = norm(mansions[(i + 1) % 28] - mansions[i])
  if (!wide || wide > 180) return
  const [from, to] = [mansions[i], mansions[i] + wide].map(ra => (ra - view.top - 90) * RAD)
  const inner = view.radius * (1 - RIM)
  if (full) {
    pen.beginPath()
    pen.arc(view.x, view.y, view.radius, from, to)
    pen.arc(view.x, view.y, inner, to, from, true)
    pen.closePath()
    pen.fillStyle = `rgb(${GOLD})`
    pen.fill()
  }
  pen.beginPath()
  pen.moveTo(view.x + inner * Math.cos(from), view.y + inner * Math.sin(from))
  pen.lineTo(view.x + view.radius * Math.cos(from), view.y + view.radius * Math.sin(from))
  pen.strokeStyle = full ? '#15110c' : `rgba(${GOLD},0.9)`
  pen.lineWidth = 1
  pen.stroke()
  const middle = (from + to) / 2
  const r = view.radius * (1 - RIM / 2)
  const size = Math.min(26, view.radius * RIM * 0.72, wide * RAD * r * 0.9)
  if (size < 7) return
  pen.font = `${size}px ${FONT}`
  pen.textAlign = 'center'
  pen.textBaseline = 'middle'
  pen.fillStyle = full ? '#15110c' : `rgb(${GOLD})`
  pen.fillText(names[i].chinese, view.x + r * Math.cos(middle), view.y + r * Math.sin(middle) + size * 0.04)
}

// Symbols that would cover each other move apart: [{ x, y }], in the order of `places`.
function spread(places, apart) {
  const spots = places.map(({ x, y }) => ({ x, y }))
  for (let round = 0; round < 12; round++) {
    spots.forEach((a, i) => spots.slice(i + 1).forEach(b => {
      let [dx, dy] = [b.x - a.x, b.y - a.y]
      const far = Math.hypot(dx, dy)
      if (far >= apart) return
      if (far < 0.01) [dx, dy] = [1, 0]
      const push = (apart - far) / 2 / (Math.hypot(dx, dy) || 1)
      a.x -= dx * push
      a.y -= dy * push
      b.x += dx * push
      b.y += dy * push
    }))
  }
  return spots
}

/**
 * What moves, over the ground. `horizon` is { sidereal, latitude } or null; `chosen` is { body }, { figure } or { mansion }.
 * Returns the bodies with their places on the screen.
 */
export function drawMoving(pen, view, sky, { bodies, horizon, chosen, way, names, brightness, width, tall }) {
  pen.clearRect(0, 0, width, tall)
  if (horizon) {
    const { sidereal, latitude } = horizon
    const edge = Array.from({ length: 181 }, (_, i) => {
      const azimuth = i * 2 * RAD
      const [sin, cos] = [Math.sin(latitude * RAD), Math.cos(latitude * RAD)]
      const dec = Math.asin(cos * Math.cos(azimuth)) / RAD
      const hour = Math.atan2(-Math.sin(azimuth), -Math.cos(azimuth) * sin) / RAD
      return [sidereal - hour, dec]
    })
    inMap(pen, view, () => {
      pen.beginPath()
      if (latitude >= 0) pen.arc(view.x, view.y, view.radius, 0, 2 * Math.PI)
      trace(pen, view, edge, true)
      pen.fillStyle = 'rgba(8,7,6,0.48)'
      pen.fill('evenodd')
      pen.beginPath()
      trace(pen, view, edge, true)
      pen.strokeStyle = `rgba(${PALE},0.55)`
      pen.lineWidth = 1
      pen.setLineDash([2, 4])
      pen.stroke()
      pen.setLineDash([])
    })
  }

  const full = new Set(bodies.filter(({ comet }) => !comet).map(({ place }) => mansionAt(sky.mansions, place[0]).index))
  for (const i of full) drawCell(pen, view, sky.mansions, i, names, true)

  inMap(pen, view, () => {
    if (chosen?.mansion !== undefined) {
      const [from, to] = [sky.mansions[chosen.mansion], sky.mansions[(chosen.mansion + 1) % 28]]
      pen.beginPath()
      pen.moveTo(view.x, view.y)
      pen.arc(view.x, view.y, view.radius, (from - view.top - 90) * RAD, (from + norm(to - from) - view.top - 90) * RAD)
      pen.closePath()
      pen.fillStyle = `rgba(${GOLD},0.13)`
      pen.fill()
    }
    const lit = chosen?.figure !== undefined ? [sky.figures[chosen.figure]] : chosen?.mansion !== undefined ? sky.figures.filter(figure => figure.main && figure.area === chosen.mansion + 1) : []
    for (const { lines, members } of lit) {
      pen.beginPath()
      for (const chain of lines) trace(pen, view, chain.map(index => sky.stars[index]))
      pen.strokeStyle = '#fff'
      pen.lineWidth = 1.5
      pen.stroke()
      pen.fillStyle = '#fff'
      for (const index of members) {
        const at = toMap(view, sky.stars[index])
        pen.beginPath()
        pen.arc(at.x, at.y, 2.6, 0, 2 * Math.PI)
        pen.fill()
      }
    }
    if (way?.length) {
      pen.beginPath()
      trace(pen, view, way)
      pen.strokeStyle = 'rgba(255,255,255,0.6)'
      pen.lineWidth = 1
      pen.stroke()
    }
  })

  const real = bodies.map(({ place }) => toMap(view, place))
  const [sun] = real
  const symbols = bodies.filter(({ comet }) => !comet).length
  const spots = spread(real.slice(0, symbols), 24)
  return bodies.map((body, i) => {
    const at = spots[i] || real[i]
    const isChosen = chosen?.body === body.name
    if (body.place[1] < 90 - EDGE) return null
    if (body.comet) {
      // The tail points away from the Sun. Its length is only a likeness.
      const away = Math.atan2(at.y - sun.y, at.x - sun.x)
      const color = isChosen ? '#fff' : brightComet(Math.max(0.6, brightness))
      const long = 34
      pen.save()
      pen.translate(at.x, at.y)
      pen.rotate(away)
      const tail = pen.createLinearGradient(0, 0, long, 0)
      tail.addColorStop(0, color)
      tail.addColorStop(1, 'rgba(120,220,190,0)')
      pen.strokeStyle = tail
      pen.lineWidth = 1.2
      pen.beginPath()
      for (const side of [-7, -2.5, 2.5, 7]) {
        pen.moveTo(0, 0)
        pen.quadraticCurveTo(long * 0.5, side * 0.4, long, side)
      }
      pen.stroke()
      pen.beginPath()
      pen.arc(0, 0, 3, 0, 2 * Math.PI)
      pen.fillStyle = color
      pen.fill()
      pen.restore()
      pen.font = `11px ${LATIN}`
      pen.textAlign = 'center'
      pen.textBaseline = 'middle'
      pen.fillStyle = color
      pen.fillText(body.name, at.x, at.y + (Math.sin(away) > 0 ? -13 : 14))
    } else {
      const size = 21
      if (Math.hypot(at.x - real[i].x, at.y - real[i].y) > 3) {
        // A dot where it really is.
        pen.beginPath()
        pen.moveTo(at.x, at.y)
        pen.lineTo(real[i].x, real[i].y)
        pen.strokeStyle = `rgba(${PALE},0.6)`
        pen.lineWidth = 0.8
        pen.stroke()
        pen.beginPath()
        pen.arc(real[i].x, real[i].y, 1.8, 0, 2 * Math.PI)
        pen.fillStyle = '#fff'
        pen.fill()
      }
      pen.beginPath()
      pen.arc(at.x, at.y, size * 0.6, 0, 2 * Math.PI)
      pen.fillStyle = 'rgba(21,17,12,0.88)'
      pen.fill()
      if (isChosen) {
        pen.strokeStyle = '#fff'
        pen.lineWidth = 1
        pen.stroke()
      }
      pen.save()
      pen.translate(at.x, at.y)
      pen.scale(size / 1000, size / 1000)
      pen.fillStyle = isChosen ? '#fff' : brightPlanet(body.name, PLANET_META[body.name].color, Math.max(0.75, brightness))
      pen.fill(SHAPES[body.name])
      pen.restore()
    }
    return { name: body.name, x: at.x, y: at.y }
  }).filter(Boolean)
}

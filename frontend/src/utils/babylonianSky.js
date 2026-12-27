// The sky of the tablets MUL.APIN as a round map: the north pole in the middle, distances from it kept true. So the three paths of
// the text are three zones: that of Enlil inside, of Anu around it, of Ea at the edge. Everything here is without a drawing;
// components/BabylonianMap.jsx draws. The constellations come from tools/build_babylonian_sky.py, the places from chinese_sky.py.

import { t } from '../i18n'
import SKY from '../data/babylonian_sky.json'
import { dot, turn, unit } from './realSky'
import { between, dayOf, direction, equatorial, norm } from './skyYear'

const RAD = Math.PI / 180
const EDGE = 150 // degrees from the pole to the rim; from Babylon nothing beyond it is ever seen
export const RADIUS = 262 // of the sky
export const RIM = 288 // of the ring with the months around it
export const MOON_REACH = 5.2 // degrees that the Moon goes away from the ecliptic to each side

/** The names in the text. */
export const OLD_NAMES = {
  Sun: 'Shamash', Moon: 'Sin', Mercury: 'Shihtu', Venus: 'Dilbat', Mars: 'Salbatanu', Jupiter: 'Sag-me-gar', Saturn: 'Kajjamanu',
}
export const BODIES = Object.keys(OLD_NAMES)
export const PLANETS = BODIES.slice(2)
/** What stands on the map along a path. */
export const pathTitle = path => t`Path of ${path}`.toUpperCase()

export const MONTHS = ['Nisannu', 'Ayyaru', 'Simanu', "Du'uzu", 'Abu', 'Ululu', 'Tashritu', 'Arahsamnu', 'Kislimu', 'Tebetu', 'Shabatu', 'Addaru']

/** The path of the Sun in a month of the ideal year, as the second tablet has it. */
export const PATH_OF_MONTH = ['Anu', 'Anu', 'Enlil', 'Enlil', 'Enlil', 'Anu', 'Anu', 'Anu', 'Ea', 'Ea', 'Ea', 'Anu']
export const SEASONS = { Enlil: 'summer and heat', Anu: 'breezes and warmth', Ea: 'winter' }

/** On the map, from its middle. Right ascension grows with the clock, as it does for someone who looks up to the pole. */
export function toMap([ra, dec]) {
  const r = (90 - dec) / EDGE * RADIUS
  return { x: r * Math.sin(ra * RAD), y: -r * Math.cos(ra * RAD), r }
}
export const isOnMap = ([, dec]) => 90 - dec < EDGE - 0.5
export const atAngle = (ra, r) => ({ x: r * Math.sin(ra * RAD), y: -r * Math.cos(ra * RAD) })
export const radiusOf = dec => (90 - dec) / EDGE * RADIUS

/** Equatorial place of a point near the ecliptic. */
export function fromEcliptic(longitude, latitude, obliquity) {
  const [x, y, z] = direction([longitude, latitude])
  const [sin, cos] = [Math.sin(obliquity * RAD), Math.cos(obliquity * RAD)]
  return equatorial([x, y * cos - z * sin, y * sin + z * cos])
}
export function longitudeOf(place, obliquity) {
  const [x, y, z] = direction(place)
  return norm(Math.atan2(y * Math.cos(obliquity * RAD) + z * Math.sin(obliquity * RAD), x) / RAD)
}

/**
 * How far from the equator the path of Anu reaches: to where the Sun stands at the turn of the months at which the text
 * makes it go over to the next path, 45° from the equinoxes. That is 16 to 17 degrees.
 */
export const borderOf = obliquity => Math.asin(Math.sin(45 * RAD) * Math.sin(obliquity * RAD)) / RAD
export const pathAt = ([, dec], border) => dec > border ? 'Enlil' : dec < -border ? 'Ea' : 'Anu'

/** The day of the ideal year of 12 months of 30 days, in which the spring equinox is on 15 Nisannu: { month, day }, month from 0. */
export function idealDay(sunLongitude) {
  const passed = norm(sunLongitude + 14.5)
  return { month: Math.floor(passed / 30) % 12, day: Math.floor(passed % 30) + 1 }
}
export const monthStart = month => norm(month * 30 - 14.5) // longitude of the Sun

/** Which constellations rise at dawn for the first time in a month, by the text: [{ day, names }]. */
export function risingsOf(month) {
  const days = new Map()
  for (const { name, rises } of SKY.figures) if (rises?.[0] === month + 1) days.set(rises[1], [...(days.get(rises[1]) || []), name])
  return [...days].sort((a, b) => a[0] - b[0]).map(([day, names]) => ({ day, names }))
}

const STEPS = 4 // between two stars of a line, to measure how far something is from it

/** The stars and constellations in the equator of the year. */
export function skyOfYear(year) {
  const moved = year.years_from_2000 / 3600000
  const stars = SKY.stars.map(([ra, dec, east, north, magnitude]) => ({
    place: equatorial(turn(year.from_j2000, direction([ra + east * moved / Math.cos(dec * RAD), dec + north * moved]))), magnitude,
  }))
  const figures = SKY.figures.map((figure, id) => {
    const members = [...new Set(figure.lines.flat())]
    const middle = equatorial(unit([0, 1, 2].map(axis => members.reduce((sum, index) => sum + direction(stars[index].place)[axis], 0))))
    const along = figure.moon ? figure.lines.flatMap(chain => chain.flatMap((index, i) => {
      const [from, to] = [index, chain[i + 1] ?? index].map(at => direction(stars[at].place))
      return Array.from({ length: STEPS }, (_, step) => unit(from.map((value, axis) => value + (to[axis] - value) * step / STEPS)))
    })) : null
    return { ...figure, id, members, middle, along, isOnMap: members.every(index => isOnMap(stars[index].place)) }
  })
  return { stars, figures, obliquity: year.obliquity, border: borderOf(year.obliquity) }
}

/** The constellation on the path of the Moon that is nearest to a place: { figure, away } in degrees. */
export function nearestOnPath(sky, place) {
  const at = direction(place)
  return sky.figures.filter(({ moon }) => moon)
    .map(figure => ({ figure, away: Math.acos(Math.min(1, Math.max(...figure.along.map(point => dot(point, at))))) / RAD }))
    .reduce((best, item) => item.away < best.away ? item : best)
}

/** The Sun, the Moon and the five planets at an instant. */
export function bodiesAt(year, sky, instant) {
  const day = dayOf(year, instant)
  return BODIES.map(name => {
    const place = between(year.places[name], day)
    return { name, place, path: pathAt(place, sky.border), longitude: longitudeOf(place, sky.obliquity), near: nearestOnPath(sky, place).figure }
  })
}

const LETTER = 0.56 // width of a letter as a part of its height
const SPACING = 0.16 // between the letters of the names of the paths
const boxAt = (x, y, wide, tall) => ({ x, y, wide, tall })
const covers = (box, { x, y }) => Math.abs(x - box.x) < box.wide / 2 && Math.abs(y - box.y) < box.tall / 2
const overlap = (a, b) => Math.abs(a.x - b.x) < (a.wide + b.wide) / 2 && Math.abs(a.y - b.y) < (a.tall + b.tall) / 2

/** The zones of the map, from the outside in: { path, outer, inner }, radii in units of the map. */
export const zonesOf = ({ border }) => [
  { path: 'Ea', outer: RADIUS, inner: radiusOf(-border) }, { path: 'Anu', outer: radiusOf(-border), inner: radiusOf(border) }, { path: 'Enlil', outer: radiusOf(border), inner: 0 },
]

/**
 * Where names go, in units of the map, away from the stars and lines: `figures` as [{ id, name, x, y }], and `paths` as
 * [{ path, r, angle }] for those written along the edge of their zone. Constellations that have no room are left out,
 * those off the path of the Moon first.
 */
export function placeNames(sky, size) {
  const onMap = sky.figures.filter(figure => figure.isOnMap)
  const spots = onMap.map(({ lines }) => lines.flatMap(chain => chain.flatMap((index, i) => {
    const [a, b] = [index, chain[i + 1] ?? index].map(at => toMap(sky.stars[at].place))
    const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 5))
    return Array.from({ length: steps }, (_, step) => ({ x: a.x + (b.x - a.x) * step / steps, y: a.y + (b.y - a.y) * step / steps }))
  })))
  const all = spots.flat()
  const taken = []

  const paths = zonesOf(sky).map(({ path, outer }) => {
    const r = outer - size * 1.15
    const half = pathTitle(path).length * size * (LETTER + SPACING) / 2 / r / RAD
    const boxes = angle => Array.from({ length: 9 }, (_, i) => {
      const { x, y } = atAngle(angle + (i / 4 - 1) * half, r + size * 0.3)
      return boxAt(x, y, size * 1.5, size * 1.5)
    })
    // Only the upper half, where letters stand upright.
    const choices = Array.from({ length: 33 }, (_, i) => (i - 16) * 5).map(angle => ({ angle, boxes: boxes(angle) }))
      .map(choice => ({ ...choice, cost: all.filter(spot => choice.boxes.some(box => covers(box, spot))).length }))
    const best = choices.reduce((a, b) => b.cost < a.cost ? b : a)
    taken.push(...best.boxes)
    return { path, r, angle: best.angle }
  })

  const order = onMap.map((figure, i) => ({ ...figure, own: spots[i] })).sort((a, b) => (a.moon ? 0 : 1) - (b.moon ? 0 : 1) || b.members.length - a.members.length)
  const figures = []
  for (const { id, name, own } of order) {
    const [wide, tall] = [name.length * size * LETTER + size * 0.5, size * 1.15]
    const middle = { x: own.reduce((sum, { x }) => sum + x, 0) / own.length, y: own.reduce((sum, { y }) => sum + y, 0) / own.length }
    let best = null
    for (const spot of own) {
      for (const [side, up] of [[0, 1], [0, -1], [1, 0], [-1, 0], [1, 1], [-1, 1], [1, -1], [-1, -1]]) {
        const gap = up ? tall / 2 + 4 : 0
        const box = boxAt(spot.x + side * (wide / 2 + (up ? 0 : 6)), spot.y + up * gap, wide, tall)
        if (Math.hypot(Math.abs(box.x) + wide / 2, Math.abs(box.y) + tall / 2) > RADIUS - 2 || taken.some(other => overlap(box, other))) continue
        const cost = all.filter(point => covers(box, point)).length * 10 + Math.hypot(box.x - middle.x, box.y - middle.y) * 0.3
        if (!best || cost < best.cost) best = { ...box, cost }
      }
    }
    if (!best) continue
    taken.push(best)
    figures.push({ id, name, x: best.x, y: best.y })
  }
  return { figures, paths }
}

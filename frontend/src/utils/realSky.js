// The sky above a place, worked out from what the server gives for a day (see real_sky.py).
// Directions are [east, north, up] of the place, and lengths are in equatorial radii of the Earth.

import { hiddenPart } from './eclipseEarth'

const RAD = Math.PI / 180
const HOUR = 3600000
const SUN_RADIUS = 696000 / 6378.137
const MOON_RADIUS = 1738.15 / 6378.137
const POLAR = 1 - 1 / 298.257 // the Earth is a little flat
export const SKY_BODIES = ['Sun', 'Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune', 'Pluto']

export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
export const unit = a => { const length = Math.hypot(...a); return a.map(value => value / length) }
const minus = (a, b) => a.map((value, i) => value - b[i])
const times = (matrix, v) => matrix.map(row => dot(row, v))
const product = (a, b) => a.map(row => [0, 1, 2].map(i => row[0] * b[0][i] + row[1] * b[1][i] + row[2] * b[2][i]))

const onSphere = (longitude, latitude) => [
  Math.cos(latitude * RAD) * Math.cos(longitude * RAD), Math.cos(latitude * RAD) * Math.sin(longitude * RAD), Math.sin(latitude * RAD)]

/** Degrees above the horizon, and from the north through the east. */
export const heightOf = v => Math.asin(Math.max(-1, Math.min(1, v[2]))) / RAD
export const azimuthOf = v => (Math.atan2(v[0], v[1]) / RAD + 360) % 360
export const towards = (azimuth, height) => {
  const [y, x, z] = onSphere(azimuth, height)
  return [x, y, z]
}

const WINDS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west']
export const windOf = azimuth => WINDS[Math.round(azimuth / 45) % 8]

const STAR_BYTES = 10
// For a colour index B−V: the hues of the sky, a little stronger than the eye sees them.
const STAR_COLORS = [[-0.3, [150, 185, 255]], [0, [196, 216, 255]], [0.3, [240, 244, 255]], [0.6, [255, 244, 222]], [1, [255, 218, 168]], [1.5, [255, 184, 120]], [2, [255, 146, 92]]]

function starColor(index) {
  const above = Math.max(1, STAR_COLORS.findIndex(([value]) => value >= index))
  const [[low, from], [high, to]] = index > 2 ? STAR_COLORS.slice(-2) : [STAR_COLORS[above - 1], STAR_COLORS[above]]
  const part = Math.min(1, Math.max(0, (index - low) / (high - low)))
  return from.map((value, i) => value + (to[i] - value) * part)
}

/** The catalogue of tools/build_sky_data.py: places for J2000 and yearly motions, both as directions. */
export function readStars(buffer) {
  const view = new DataView(buffer)
  const count = buffer.byteLength / STAR_BYTES
  const [places, motions, colors, magnitudes] = [new Float32Array(count * 3), new Float32Array(count * 3), new Uint8Array(count * 3), new Float32Array(count)]
  for (let i = 0; i < count; i++) {
    const at = i * STAR_BYTES
    const ra = view.getUint16(at, true) / 65536 * 360
    const dec = view.getInt16(at + 2, true) / 32767 * 90
    const [east, north] = [view.getInt16(at + 4, true), view.getInt16(at + 6, true)].map(value => value / 3600000 * RAD)
    const [sinRa, cosRa, sinDec, cosDec] = [Math.sin(ra * RAD), Math.cos(ra * RAD), Math.sin(dec * RAD), Math.cos(dec * RAD)]
    places.set([cosDec * cosRa, cosDec * sinRa, sinDec], i * 3)
    motions.set([-sinRa * east - sinDec * cosRa * north, cosRa * east - sinDec * sinRa * north, cosDec * north], i * 3)
    magnitudes[i] = view.getUint8(at + 8) / 25 - 2
    colors.set(starColor(view.getUint8(at + 9) / 100 - 0.5), i * 3)
  }
  return { count, places, motions, colors, magnitudes }
}

/** Where the stars were in another year, as directions in the axes of J2000. */
export function starsInYear({ count, places, motions }, years) {
  const moved = new Float32Array(count * 3)
  for (let i = 0; i < count; i++) moved.set(unit([0, 1, 2].map(axis => places[i * 3 + axis] + motions[i * 3 + axis] * years)), i * 3)
  return moved
}

// By a curve through the four nearest hours.
function blendAt(day, instant) {
  const position = (instant - day.start) / HOUR
  const first = Math.min(day.steps.length - 4, Math.max(0, Math.floor(position) - 1))
  const near = day.steps.slice(first, first + 4)
  const weights = near.map((_, i) => near.reduce((all, __, j) => i === j ? all : all * (position - first - j) / (i - j), 1))
  return pick => near.reduce((sum, step, i) => sum + weights[i] * pick(step), 0)
}

// From the equator and equinox of the date to [east, north, up].
function toHorizon(sidereal, { latitude, longitude }) {
  const [sin, cos] = [Math.sin((sidereal + longitude) * RAD), Math.cos((sidereal + longitude) * RAD)]
  const [sinLat, cosLat] = [Math.sin(latitude * RAD), Math.cos(latitude * RAD)]
  return [[-sin, cos, 0], [-sinLat * cos, -sinLat * sin, cosLat], [cosLat * cos, cosLat * sin, sinLat]]
}

// From the centre of the Earth to the place, in its own directions.
function standing({ latitude }) {
  const [sin, cos] = [Math.sin(latitude * RAD), Math.cos(latitude * RAD)]
  const n = 1 / Math.sqrt(cos * cos + POLAR * POLAR * sin * sin)
  return [0, n * sin * cos * (POLAR * POLAR - 1), n * (cos * cos + POLAR * POLAR * sin * sin)]
}

function cometAt(comet, day, instant) {
  const position = Math.min(2.999, Math.max(0, (instant - day.start) / HOUR / 8))
  const [a, b] = comet.places.slice(Math.floor(position), Math.floor(position) + 2).map(([ra, dec]) => onSphere(ra, dec))
  const part = position % 1
  return unit(a.map((value, i) => value + (b[i] - value) * part))
}

/** One body as seen from the place: { direction, distance }. */
export function bodyAt(day, instant, place, name) {
  const blend = blendAt(day, instant)
  const horizon = toHorizon(blend(step => step.sidereal), place)
  return seenFrom(blend, horizon, standing(place), name)
}

function seenFrom(blend, horizon, here, name) {
  const from = times(horizon, [0, 1, 2].map(axis => blend(step => step.places[name][axis])))
  const seen = minus(from, here)
  return { name, from, seen, direction: unit(seen), distance: Math.hypot(...seen) }
}

/**
 * All that is needed to draw the sky at `instant` (ms) above `place` ({ latitude, longitude }).
 * `stars` turns a direction of J2000, and `ecliptic` one of the ecliptic of the date, to [east, north, up].
 */
export function skyAt(day, instant, place) {
  const blend = blendAt(day, instant)
  const sidereal = blend(step => step.sidereal)
  const horizon = toHorizon(sidereal, place)
  const here = standing(place)
  const bodies = Object.fromEntries(SKY_BODIES.map(name => [name, seenFrom(blend, horizon, here, name)]))
  const { Sun: sun, Moon: moon } = bodies
  sun.radius = Math.asin(SUN_RADIUS / sun.distance)
  moon.radius = Math.asin(MOON_RADIUS / moon.distance)
  const [sinTilt, cosTilt] = [Math.sin(day.obliquity * RAD), Math.cos(day.obliquity * RAD)]
  const ecliptic = product(horizon, [[1, 0, 0], [0, cosTilt, -sinTilt], [0, sinTilt, cosTilt]])

  // The Earth's shadow where the Moon is: its axis goes from the centre of the Earth away from the Sun.
  const sunAway = Math.hypot(...sun.from)
  const away = sun.from.map(value => -value / sunAway)
  const along = dot(moon.from, away)
  const shadow = {
    offset: minus(away.map(value => value * along), moon.from).map(value => value / MOON_RADIUS),
    umbra: along > 0 ? 1.02 * (1 - along * (SUN_RADIUS - 1) / sunAway) / MOON_RADIUS : -1,
    penumbra: along > 0 ? 1.02 * (1 + along * (SUN_RADIUS + 1) / sunAway) / MOON_RADIUS : -1,
  }
  const apart = Math.acos(Math.min(1, dot(sun.direction, moon.direction)))
  return {
    instant, bodies, ecliptic, shadow,
    stars: product(horizon, day.from_j2000),
    apart, // between the Sun and the Moon, in radians
    hidden: hiddenPart(apart / sun.radius, 1, moon.radius / sun.radius), // the part of the Sun behind the Moon
    moonLit: (1 + dot(unit(minus(sun.from, moon.from)), unit(moon.seen.map(value => -value)))) / 2,
    comets: day.comets.map(comet => ({ ...comet, direction: times(horizon, cometAt(comet, day, instant)) })),
    angles: anglesAt(sidereal + place.longitude, place.latitude, day.obliquity),
  }
}

// Longitudes from the equinox of the points where the ecliptic rises and where it is highest or lowest on the meridian.
export function anglesAt(degrees, latitude, obliquity) {
  const [sin, cos] = [Math.sin(degrees * RAD), Math.cos(degrees * RAD)]
  const [sinTilt, cosTilt] = [Math.sin(obliquity * RAD), Math.cos(obliquity * RAD)]
  const asc = Math.atan2(cos, -(sin * cosTilt + Math.tan(latitude * RAD) * sinTilt)) / RAD
  const mc = Math.atan2(sin, cos * cosTilt) / RAD
  return { ASC: asc, MC: mc, DSC: asc + 180, IC: mc + 180 }
}

export const onEcliptic = (ecliptic, longitude, latitude = 0) => times(ecliptic, onSphere(longitude, latitude))
export const turn = times

/** The longitude in the zodiac, as in the chart: from the centre of the Earth. */
export function longitudeOf(sky, name, shift) {
  const v = unit(sky.bodies[name].from)
  const column = i => sky.ecliptic.map(row => row[i])
  return (Math.atan2(dot(v, column(1)), dot(v, column(0))) / RAD - shift + 720) % 360
}

/** When the body crosses the horizon between `from` and `to`: [{ rises, instant }]. The upper edge counts for the Sun and Moon. */
export function crossings(day, place, name, from, to) {
  const edge = name === 'Sun' || name === 'Moon' ? -0.833 : -0.567 // with the bending of light in the air
  const height = instant => heightOf(bodyAt(day, instant, place, name).direction) - edge
  const found = []
  const step = HOUR / 4
  let before = height(from)
  for (let instant = from + step; instant <= to; instant += step) {
    const now = height(instant)
    if (before > 0 !== now > 0) {
      let [low, high] = [instant - step, instant]
      while (high - low > 5000) {
        const middle = (low + high) / 2
        if (height(middle) > 0 === before > 0) low = middle
        else high = middle
      }
      found.push({ rises: now > 0, instant: high })
    }
    before = now
  }
  return found
}

// The view: a stereographic picture, as in a planetarium, in which small figures keep their shape.

export function viewOf({ azimuth, height, field }, width, tall) {
  const front = towards(azimuth, height)
  const right = towards(azimuth + 90, 0)
  const scale = Math.max(width, tall) / 2 / Math.tan(field / 4 * RAD)
  return { front, right, up: cross(right, front), scale, x: width / 2, y: tall / 2, width, tall }
}

/** Where a direction is on the screen; `depth` is -1 right behind. */
export function toScreen(view, v) {
  const depth = dot(v, view.front)
  const k = view.scale / Math.max(0.02, 1 + depth)
  return { x: view.x + k * dot(v, view.right), y: view.y - k * dot(v, view.up), depth }
}

export function fromScreen(view, x, y) {
  const [a, b] = [(x - view.x) / view.scale, (view.y - y) / view.scale]
  const r = a * a + b * b
  return [0, 1, 2].map(i => (2 * a * view.right[i] + 2 * b * view.up[i] + (1 - r) * view.front[i]) / (1 + r))
}

/** The pixels of a radian there. */
export const pixelsAt = (view, depth) => view.scale / Math.max(0.02, 1 + depth)

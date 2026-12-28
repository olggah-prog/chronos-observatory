// How the Sun shines on the Earth through the year. The place of the Sun is worked out here (after J. Meeus, a hundredth of a degree in
// our time), so that the picture can run through a year without asking the server. The exact moments of the seasons are those of the server.

import { cross, dot, unit } from './realSky'

const RAD = Math.PI / 180
const DAY = 86400000
const J2000 = Date.UTC(2000, 0, 1, 12)
const EDGE = -0.833 // the height of the Sun at sunrise: its upper edge is seen, and the air bends the light

const sin = degrees => Math.sin(degrees * RAD)
const cos = degrees => Math.cos(degrees * RAD)
const nearZero = degrees => ((degrees + 180) % 360 + 360) % 360 - 180
const onSphere = (longitude, latitude) => [cos(latitude) * cos(longitude), cos(latitude) * sin(longitude), sin(latitude)]

function sunLongitude(instant) {
  const c = (instant - J2000) / DAY / 36525
  const mean = 280.46646 + 36000.76983 * c + 0.0003032 * c * c
  const anomaly = 357.52911 + 35999.05029 * c - 0.0001537 * c * c
  const centre = (1.914602 - 0.004817 * c - 0.000014 * c * c) * sin(anomaly) + (0.019993 - 0.000101 * c) * sin(2 * anomaly) + 0.000289 * sin(3 * anomaly)
  return { mean, longitude: mean + centre - 0.00569, tilt: 23.439291 - 0.0130042 * c + 0.0000005036 * c ** 3 }
}

const LONGITUDES = { 'March equinox': 0, 'June solstice': 90, 'September equinox': 180, 'December solstice': 270 }

/** How far the Sun worked out here is from the one of the server, in degrees: the clock of the Earth was ahead in antiquity. `seasons` are those of a chart. */
export const sunCorrection = seasons => seasons.length
  ? seasons.reduce((sum, { name, exact_utc }) => sum + nearZero(LONGITUDES[name] - sunLongitude(Date.parse(exact_utc)).longitude), 0) / seasons.length
  : 0

/**
 * Where the Sun is overhead at `instant`: { latitude, longitude }, and the Earth as seen from the side, with the Sun on the left and the
 * way of the Earth level: `right`, `up` and `front` are directions fixed to the Earth.
 */
export function sunOver(instant, correction = 0) {
  const { mean, longitude: raw, tilt } = sunLongitude(instant)
  const longitude = raw + correction
  const latitude = Math.asin(sin(tilt) * sin(longitude)) / RAD
  const ascension = Math.atan2(cos(tilt) * sin(longitude), cos(longitude)) / RAD
  const hours = ((instant % DAY + DAY) % DAY) / 3600000
  const overhead = nearZero(-(hours - 12) * 15 - nearZero(mean + correction - 0.00569 - ascension))
  const right = onSphere(overhead, latitude).map(value => -value)
  const up = onSphere(270 - ascension + overhead, 90 - tilt)
  return { latitude, longitude: overhead, tilt, right, up, front: unit(cross(right, up)) }
}

/** How long the day is at a latitude, in minutes: 0 in the polar night and 1440 under the midnight Sun. */
export function dayLength(latitude, sunLatitude) {
  const cosine = (sin(EDGE) - sin(latitude) * sin(sunLatitude)) / Math.max(1e-9, cos(latitude) * cos(sunLatitude))
  return cosine >= 1 ? 0 : cosine <= -1 ? 1440 : Math.round(Math.acos(cosine) / RAD * 8)
}

/** Where a point of the Earth is on that picture, from -1 to 1: { x, y, depth, lit }. It is in front when `depth` is above 0. */
export function placeOn({ right, up, front }, longitude, latitude) {
  const v = onSphere(longitude, latitude)
  return { x: dot(v, right), y: -dot(v, up), depth: dot(v, front), lit: dot(v, right) < 0 }
}

/** The points of a circle of latitude there. */
export const parallelOf = (latitude, view, steps = 180) => Array.from({ length: steps + 1 }, (_, i) => placeOn(view, i / steps * 360, latitude))

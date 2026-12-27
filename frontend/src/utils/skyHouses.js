// How a house system divides the sky itself, not only the ecliptic. The cusps of the chart are the points
// where these boundaries cross the ecliptic. Directions are [east, north, up], as in realSky.js.

import { dot, towards, unit } from './realSky'

const RAD = Math.PI / 180
const STEPS = 72
const range = (from, to) => Array.from({ length: STEPS + 1 }, (_, i) => from + (to - from) * i / STEPS)
const back = points => points.map(v => v.map(value => -value))

// A point by its angle west of the meridian and its declination.
function atHourAngle(angle, declination, latitude) {
  const [sinA, cosA, sinD, cosD, sinL, cosL] = [angle, declination, latitude].flatMap(value => [Math.sin(value * RAD), Math.cos(value * RAD)])
  return [-cosD * sinA, sinD * cosL - cosD * cosA * sinL, sinD * sinL + cosD * cosA * cosL]
}

// The same sky after the Earth has turned: directions move around the pole by so many degrees to the west.
function turned(v, degrees, latitude) {
  const [sinL, cosL, sin, cos] = [Math.sin(latitude * RAD), Math.cos(latitude * RAD), Math.sin(degrees * RAD), Math.cos(degrees * RAD)]
  const [toWest, toEquator, toPole] = [-v[0], v[2] * cosL - v[1] * sinL, v[1] * cosL + v[2] * sinL]
  const [west, equator] = [toWest * cos + toEquator * sin, toEquator * cos - toWest * sin]
  return [-west, toPole * cosL - equator * sinL, equator * cosL + toPole * sinL]
}

// Half a circle from the north point of the horizon to the south point, through `v`.
function throughHorizon(v) {
  const side = unit([v[0], 0, v[2]])
  return range(0, 180).map(t => [side[0] * Math.sin(t * RAD), Math.cos(t * RAD), side[2] * Math.sin(t * RAD)])
}

const inPrimeVertical = degrees => throughHorizon([Math.cos(degrees * RAD), 0, -Math.sin(degrees * RAD)])

// Placidus: every point rises, culminates and sets in its own time, and a third of that time is a house.
function byTime(cusp, latitude) {
  const reach = Math.min(89.9, 90 - Math.abs(latitude))
  // Closer together towards the ends, where the lines bend. Beyond them the sky never sets or never rises.
  return range(-90, 90).map(t => {
    const declination = reach * Math.sin(t * RAD)
    const day = Math.acos(Math.max(-1, Math.min(1, -Math.tan(latitude * RAD) * Math.tan(declination * RAD)))) / RAD
    const night = 180 - day
    const angle = { 11: -day / 3, 12: -2 * day / 3, 2: -day - night / 3, 3: -day - 2 * night / 3, 5: day + 2 * night / 3, 6: day + night / 3, 8: 2 * day / 3, 9: day / 3 }[cusp]
    return atHourAngle(angle, declination, latitude)
  })
}

// Koch: the horizon as it stands when the Midheaven has gone a third, two thirds of its way.
function byBirthplace(cusp, latitude, midheaven) {
  const declination = Math.asin(Math.max(-1, Math.min(1, dot(midheaven, [0, Math.cos(latitude * RAD), Math.sin(latitude * RAD)])))) / RAD
  const rise = Math.asin(Math.max(-1, Math.min(1, Math.tan(latitude * RAD) * Math.tan(declination * RAD)))) / RAD
  const opposite = { 5: 11, 6: 12, 8: 2, 9: 3 }[cusp]
  const ahead = { 11: -60 - 2 * rise / 3, 12: -30 - rise / 3, 2: 30 + rise / 3, 3: 60 + 2 * rise / 3 }[opposite || cusp]
  const points = range(0, 180).map(azimuth => turned(towards(azimuth, 0), -ahead, latitude))
  return opposite ? back(points) : points
}

/**
 * The boundaries of the twelve houses: [{ number, points, cusp }], each a line of directions, and the longitude
 * from the equinox at which it crosses the ecliptic. `shift` is where 0° Aries of the zodiac in use stands.
 * `onEcliptic(longitude, latitude)` gives a direction, and `angles` are those of skyAt().
 */
export function housesInSky(system, latitude, angles, shift, onEcliptic) {
  const numbers = Array.from({ length: 12 }, (_, i) => i + 1)
  if (system === 'W' || system === 'A') {
    const first = system === 'A' ? angles.ASC : Math.floor((angles.ASC - shift) / 30) * 30 + shift
    return numbers.map(number => {
      const cusp = first + (number - 1) * 30
      return { number, cusp, points: range(-90, 90).map(latitude => onEcliptic(cusp, latitude)) }
    })
  }
  const midheaven = onEcliptic(angles.MC, 0)
  const pole = onEcliptic(0, 90)
  const [zero, quarter] = [onEcliptic(0, 0), onEcliptic(90, 0)]
  return numbers.map(number => {
    const main = number % 3 === 1 // the horizon and the meridian are the same in all of these
    const points = main || system === 'C' ? inPrimeVertical((number - 1) * 30)
      : system === 'R' ? throughHorizon(atHourAngle(-90 - (number - 1) * 30, 0, latitude))
        : system === 'P' ? byTime(number, latitude) : byBirthplace(number, latitude, midheaven)
    let cusp = { 1: angles.ASC, 4: angles.IC, 7: angles.DSC, 10: angles.MC }[number]
    for (let i = 1; !main && i < points.length; i++) {
      const [a, b] = [dot(points[i - 1], pole), dot(points[i], pole)]
      if (a > 0 === b > 0) continue
      const v = points[i].map((value, axis) => value * a / (a - b) - points[i - 1][axis] * b / (a - b))
      cusp = Math.atan2(dot(v, quarter), dot(v, zero)) / RAD
      break
    }
    return { number, cusp, points }
  })
}

/** The house of a longitude from the equinox, as in the chart: by the cusps on the ecliptic. */
export function houseAt(houses, longitude) {
  const ahead = (from, to) => ((to - from) % 360 + 360) % 360
  return houses.find(({ cusp }, i) => ahead(cusp, longitude) < ahead(cusp, houses[(i + 1) % 12].cusp))?.number
}

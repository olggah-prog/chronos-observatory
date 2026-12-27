// The dial of the Prague astronomical clock (Orloj, 1410): the sky over a place laid flat from the north pole of the heavens.
// The south pole is in the middle, noon at the top and the east on the left. The distance from the middle shows the declination,
// so the summer Sun goes around farther out than the winter Sun, and the zodiac stands out of the middle.
// Lengths are in units of the drawing, where the equator has the radius EQUATOR; y grows downwards.

import { ZODIAC_META } from './planets'
import { anglesAt } from './realSky'
import { between, dayOf, norm } from './skyYear'

const RAD = Math.PI / 180
export const EQUATOR = 100
export const TWILIGHT = -18 // height of the Sun at which the night is dark
export const HOURS_RING = { inner: 155, outer: 175 } // the Roman numerals
export const CZECH_RING = { inner: 180, outer: 200 } // the hours since sunset
const ZODIAC_WIDTH = 10 // degrees of latitude that the ring of the signs takes, to the south of the ecliptic
export const OLD_PLANETS = ['Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn']
export const PRAGUE = { name: 'Prague', latitude: 50.087, longitude: 14.4208, timeZone: 'Europe/Prague' }

const clamp = value => Math.max(-1, Math.min(1, value))
export const radiusOf = declination => EQUATOR * Math.tan((45 + declination / 2) * RAD)

/** At an angle in degrees from noon, with the clock. */
export const polar = (angle, radius) => ({ x: radius * Math.sin(angle * RAD), y: -radius * Math.cos(angle * RAD) })

/** The circle on which everything has this height above the horizon: { y, r, inside }; `inside` says if what is lower is in it. */
export function heightCircle(height, latitude) {
  // On the equator the horizon would be a straight line.
  const place = Math.abs(latitude) < 0.05 ? 0.05 : latitude
  const onMeridian = angle => EQUATOR * Math.tan(angle / 2 * RAD) // from the south pole through noon
  const [a, b] = [onMeridian(90 + place - (90 - height)), onMeridian(90 + place + (90 - height))]
  const lowest = onMeridian(270 + place)
  const [y, r] = [-(a + b) / 2, Math.abs(a - b) / 2]
  return { y, r, inside: Math.abs(-lowest - y) < r }
}

/** Degrees that a body goes from the horizon to its highest point; null when it does not rise or does not set. */
export function halfDay(declination, latitude) {
  const cos = -Math.tan(declination * RAD) * Math.tan(latitude * RAD)
  return Math.abs(cos) >= 1 ? null : Math.acos(cos) / RAD
}

function fromEcliptic(longitude, latitude, obliquity) {
  const [sin, cos] = [Math.sin(obliquity * RAD), Math.cos(obliquity * RAD)]
  const [x, y, z] = [Math.cos(latitude * RAD) * Math.cos(longitude * RAD), Math.cos(latitude * RAD) * Math.sin(longitude * RAD), Math.sin(latitude * RAD)]
  return [norm(Math.atan2(y * cos - z * sin, x) / RAD), Math.asin(clamp(y * sin + z * cos)) / RAD]
}

export function eclipticLongitude([ra, dec], obliquity) {
  const [sin, cos] = [Math.sin(obliquity * RAD), Math.cos(obliquity * RAD)]
  return norm(Math.atan2(Math.sin(ra * RAD) * cos + Math.tan(dec * RAD) * sin, Math.cos(ra * RAD)) / RAD)
}

// A point of the ring, which is drawn with the equinox at the top and then turned as a whole.
const onRing = (longitude, latitude, obliquity) => {
  const [ra, dec] = fromEcliptic(longitude, latitude, obliquity)
  return polar(-ra, radiusOf(dec))
}

function circleOnRing(latitude, obliquity) {
  const [a, b] = [onRing(90, latitude, obliquity), onRing(270, latitude, obliquity)]
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, r: Math.hypot(a.x - b.x, a.y - b.y) / 2 }
}

/** The ring of the zodiac before it is turned. `shift` is where the first sign begins, from the equinox. */
export function zodiacRing(obliquity, shift) {
  const mark = (longitude, to) => ({ from: onRing(longitude, 0, obliquity), to: onRing(longitude, to, obliquity) })
  return {
    outer: circleOnRing(0, obliquity),
    inner: circleOnRing(-ZODIAC_WIDTH, obliquity),
    signs: ZODIAC_META.map(({ name }, i) => ({ name, edge: mark(i * 30 + shift, -ZODIAC_WIDTH), middle: onRing(i * 30 + 15 + shift, -ZODIAC_WIDTH / 2, obliquity) })),
    degrees: Array.from({ length: 360 }, (_, i) => i).filter(i => i % 30).map(i => mark(i + shift, i % 10 ? -1 : -2.2)),
  }
}

/** The lines that part the day, from sunrise to sunset, into twelve hours of equal length, and the places for their numbers. */
export function dayHours(latitude, obliquity) {
  const steps = Array.from({ length: 33 }, (_, i) => -obliquity + 2 * obliquity * i / 32)
  const at = (declination, part) => {
    const half = halfDay(declination, latitude)
    return half === null ? null : polar(-half + 2 * half * part / 12, radiusOf(declination))
  }
  return {
    lines: Array.from({ length: 11 }, (_, i) => steps.map(declination => at(declination, i + 1)).filter(Boolean)).filter(line => line.length > 1),
    numbers: Array.from({ length: 12 }, (_, i) => ({ number: i + 1, at: at(obliquity * 0.83, i + 0.5) })).filter(({ at: place }) => place),
  }
}

/** A line along the horizon for a word, from left to right, or null where the horizon is not there. `away` is above it. */
export function alongHorizon(latitude, side, away, length) {
  const { y, r, inside } = heightCircle(0, latitude)
  const half = halfDay(8, latitude)
  if (half === null) return null
  const middle = polar(side * half, radiusOf(8))
  const radius = r + (inside ? away : -away)
  const turn = Math.atan2(middle.y - y, middle.x)
  const reach = length / 2 / radius
  const [from, to] = [turn - reach, turn + reach].map(angle => ({ x: radius * Math.cos(angle), y: y + radius * Math.sin(angle) })).sort((a, b) => a.x - b.x)
  return `M${from.x},${from.y} A${radius},${radius} 0 0 ${inside ? 1 : 0} ${to.x},${to.y}`
}

function placed(year, name, day, sidereal) {
  const [ra, dec] = between(year.places[name], day)
  const angle = norm(sidereal - ra)
  return { name, angle, declination: dec, longitude: eclipticLongitude([ra, dec], year.obliquity), ...polar(angle, radiusOf(dec)) }
}

/**
 * What the dial shows. Angles are degrees from noon with the clock, longitudes are from the equinox, hours are with decimals.
 * `sunHour` is the time by the Sun, `czechHour` since sunset, `dayHour` { number, isDay } the unequal hour, `starHour` the sidereal time.
 */
export function readDial(year, instant, sidereal, latitude) {
  const day = dayOf(year, instant)
  const [sun, moon, ...planets] = ['Sun', 'Moon', ...OLD_PLANETS].map(name => placed(year, name, day, sidereal))
  const half = halfDay(sun.declination, latitude)
  const height = Math.asin(clamp(Math.sin(sun.declination * RAD) * Math.sin(latitude * RAD)
    + Math.cos(sun.declination * RAD) * Math.cos(latitude * RAD) * Math.cos(sun.angle * RAD))) / RAD
  let dayHour = null
  if (half !== null) {
    const sinceRise = norm(sun.angle + half)
    const isDay = sinceRise < 2 * half
    const part = isDay ? sinceRise / (2 * half) : (sinceRise - 2 * half) / (360 - 2 * half)
    dayHour = { isDay, number: Math.min(12, Math.floor(part * 12) + 1) }
  }
  const ascendant = norm(anglesAt(sidereal, latitude, year.obliquity).ASC)
  const [ra, dec] = fromEcliptic(ascendant, 0, year.obliquity)
  return {
    sun, moon, planets, height, dayHour, half, sidereal, ascendant,
    rising: polar(sidereal - ra, radiusOf(dec)),
    sunHour: (sun.angle / 15 + 12) % 24,
    czechHour: half === null ? null : norm(sun.angle - half) / 15,
    starHour: sidereal / 15,
    elongation: norm(moon.longitude - sun.longitude),
  }
}

/** "14:07" of hours with decimals. */
export function hoursText(hours) {
  const minutes = Math.floor(hours * 60 + 1e-6) % 1440
  return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}`
}

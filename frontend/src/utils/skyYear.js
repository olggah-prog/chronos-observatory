// A year of the sky as the server gives it, with a place for every day, see chinese_sky.py.

import { unit } from './realSky'

const RAD = Math.PI / 180
const DAY = 86400000
const DAILY_TURN = 360.98564736629 // degrees that the Earth turns in a day, against the equinox

export const norm = angle => ((angle % 360) + 360) % 360
export const direction = ([ra, dec]) => [Math.cos(dec * RAD) * Math.cos(ra * RAD), Math.cos(dec * RAD) * Math.sin(ra * RAD), Math.sin(dec * RAD)]
export const equatorial = v => [norm(Math.atan2(v[1], v[0]) / RAD), Math.asin(Math.max(-1, Math.min(1, v[2]))) / RAD]

/** The place at a position in a list with one place a day, by a curve through the four nearest days. */
export function between(places, position) {
  const first = Math.max(0, Math.min(places.length - 4, Math.floor(position) - 1))
  const near = places.slice(first, first + 4)
  const sum = [0, 0, 0]
  near.forEach((place, i) => {
    const weight = near.reduce((all, _, j) => i === j ? all : all * (position - first - j) / (i - j), 1)
    direction(place).forEach((value, axis) => { sum[axis] += weight * value })
  })
  return equatorial(unit(sum))
}

export const dayOf = (year, instant) => (instant - year.start) / DAY
export const covers = (year, instant) => Boolean(year) && dayOf(year, instant) >= 0 && dayOf(year, instant) <= year.places.Sun.length - 1

/** The angle by which the sky over the place is turned from the equinox: its sidereal time in degrees. */
export const turnedAt = (year, instant, longitude) => norm(year.sidereal + DAILY_TURN * dayOf(year, instant) + longitude)

/**
 * The same, but between whole days from `chartInstant` it goes on evenly, so that a picture in which the days go by
 * shows the same hour of the clock on every day and does not whirl.
 */
export function siderealAt(year, instant, chartInstant, longitude) {
  const days = (instant - chartInstant) / DAY
  const whole = Math.floor(days)
  return norm(turnedAt(year, chartInstant + whole * DAY, longitude) + (DAILY_TURN - 360) * (days - whole))
}

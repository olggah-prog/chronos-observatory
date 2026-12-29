import { signAt } from './selection'

// The figure that a planet draws around the Earth until its cycle begins again, from /api/planet-cycle.

const DAY = 86400000
const RAD = Math.PI / 180

// `years` until the figure closes, and how many `loops` it has. The same as in planet_cycle.py.
const CYCLES = {
  Mercury: { years: 7, loops: 22 }, Venus: { years: 8, loops: 5 }, Mars: { years: 15, loops: 7 }, Jupiter: { years: 12, loops: 11 },
  Saturn: { years: 29, loops: 28 }, Uranus: { years: 84, loops: 83 }, Neptune: { years: 165, loops: 164 }, Pluto: { years: 248, loops: 247 },
}

export const hasCycle = body => body in CYCLES
export const PLANETS_WITH_CYCLE = Object.keys(CYCLES)
export const cycleOf = body => CYCLES[body]

// 0° Aries is at the left and the signs go on counterclockwise, as on the wheel in World.
export const directionOf = longitude => [-Math.cos(longitude * RAD), Math.sin(longitude * RAD)]

const pointsOf = places => places.map(([longitude, distance]) => directionOf(longitude).map(value => value * distance))

/** What the server sends, made ready for drawing: points in Earth to Sun distances, y downwards, the Earth in the middle. */
export function readCycle({ body, zodiac, start_utc, step_days, places, sun }) {
  return {
    body, zodiac, places,
    start: Date.parse(start_utc),
    length: (places.length - 1) * step_days * DAY,
    way: pointsOf(places),
    sunWay: sun && pointsOf(sun),
    reach: Math.max(...places.map(([, distance]) => distance)),
  }
}

export const partOf = (cycle, instant) => (instant - cycle.start) / cycle.length
export const instantOfPart = (cycle, part) => cycle.start + part * cycle.length

const between = (a, b, share) => a + (b - a) * share

/** Where the planet and the Sun are when a part of the cycle has passed. `index` is the last point of the way before that. */
export function stateAt(cycle, part) {
  const last = cycle.places.length - 1
  const index = Math.min(last - 1, Math.floor(part * last))
  const share = part * last - index
  const [[longitude, distance], [next, nextDistance]] = cycle.places.slice(index, index + 2)
  const turn = (next - longitude + 540) % 360 - 180
  const on = way => way && [0, 1].map(axis => between(way[index][axis], way[index + 1][axis], share))
  const now = (longitude + turn * share + 360) % 360
  return {
    index, point: on(cycle.way), sun: on(cycle.sunWay), longitude: now, distance: between(distance, nextDistance, share),
    retrograde: turn < 0, sign: signAt(now), degree: Math.floor(now % 30),
  }
}

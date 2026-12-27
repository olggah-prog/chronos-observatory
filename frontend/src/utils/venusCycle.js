// Venus as it is seen from the Earth, for the table of Venus in the Dresden Codex. The orbits are the ellipses that
// E. M. Standish (JPL) gives for 3000 BC to 3000 AD, good to a fraction of a degree, so no server is needed.
// Instants are milliseconds of UTC.

const RAD = Math.PI / 180
const DAY = 86400000
const CENTURY = 36525 * DAY
const J2000 = Date.parse('2000-01-01T12:00:00Z')
const SYNODIC = 583.92137 * DAY
const NEAR = Date.parse('2022-01-09T00:00:00Z') // Venus between the Earth and the Sun

// Half the great axis in AU, eccentricity, inclination, mean longitude, perihelion, node; with their change in a century.
const VENUS = [[0.72332102, -0.00000026], [0.00676399, -0.00005107], [3.39777545, 0.00043494], [181.9797085, 58517.8156026], [131.76755713, 0.05679648], [76.67261496, -0.27274174]]
const EARTH = [[1.00000018, -0.00000003], [0.01673163, -0.00003661], [-0.00054346, -0.01337178], [100.46691572, 35999.37306329], [102.93005885, 0.3179526], [-5.11260389, -0.24123856]]

// The turning of the Earth slows down, so clocks and planets drift apart: by a day around 3500 BC (Morrison and Stephenson).
const planetTime = instant => instant + (32 * ((instant - J2000) / CENTURY + 1.8) ** 2 - 20) * 1000

const signed = angle => ((angle + 180) % 360 + 360) % 360 - 180

function placeOf(orbit, instant) {
  const centuries = (planetTime(instant) - J2000) / CENTURY
  const [a, e, inclination, longitude, perihelion, node] = orbit.map(([start, change]) => start + change * centuries)
  const mean = signed(longitude - perihelion) * RAD
  let eccentric = mean
  for (let i = 0; i < 6; i++) eccentric -= (eccentric - e * Math.sin(eccentric) - mean) / (1 - e * Math.cos(eccentric))
  const [x, y] = [a * (Math.cos(eccentric) - e), a * Math.sqrt(1 - e * e) * Math.sin(eccentric)]
  const angle = Math.atan2(y, x) + (perihelion - node) * RAD
  const r = Math.hypot(x, y)
  const [cosNode, sinNode, cosTilt, sinTilt] = [Math.cos(node * RAD), Math.sin(node * RAD), Math.cos(inclination * RAD), Math.sin(inclination * RAD)]
  return [
    r * (cosNode * Math.cos(angle) - sinNode * Math.sin(angle) * cosTilt),
    r * (sinNode * Math.cos(angle) + cosNode * Math.sin(angle) * cosTilt),
    r * Math.sin(angle) * sinTilt,
  ]
}

const longitudeOf = ([x, y]) => Math.atan2(y, x) / RAD

/** How far Venus stands from the Sun in the sky, in degrees: negative to the west of it, as the morning star. */
export function elongation(instant) {
  const [venus, earth] = [placeOf(VENUS, instant), placeOf(EARTH, instant)]
  const sight = venus.map((value, i) => value - earth[i])
  const sun = earth.map(value => -value)
  const cos = sight.reduce((sum, value, i) => sum + value * sun[i], 0) / Math.hypot(...sight) / Math.hypot(...sun)
  return Math.acos(Math.max(-1, Math.min(1, cos))) / RAD * (signed(longitudeOf(sight) - longitudeOf(sun)) < 0 ? -1 : 1)
}

// The moment near `guess` when Venus and the Earth are at an angle of `apart` seen from the Sun.
function meeting(guess, apart) {
  let instant = guess
  for (let i = 0; i < 8; i++) {
    const angle = signed(longitudeOf(placeOf(VENUS, instant)) - longitudeOf(placeOf(EARTH, instant)) - apart)
    instant -= angle / 360 * SYNODIC
  }
  return instant
}

/** When Venus is between the Earth and the Sun, for the `count`th time after January 2022. */
const inferior = count => meeting(NEAR + count * SYNODIC, 0)

// The Dresden Codex, pages 46 to 50: for how many days Venus is seen and hidden. Together they are 584.
export const CODEX = [
  { days: 236, name: 'Morning star', seen: true },
  { days: 90, name: 'Hidden behind the Sun', seen: false },
  { days: 250, name: 'Evening star', seen: true },
  { days: 8, name: 'Hidden before the Sun', seen: false },
]
export const CODEX_DAYS = 584
export const RISING_DAY = 4 // days from the meeting with the Sun to the first rising, half of the 8

/**
 * The cycle of Venus around an instant, from the first rising as the morning star to the next one. `start`, `end` and `behind`, when it is
 * behind the Sun, are instants. The first rising is taken 4 days after Venus passes the Sun; in the sky it differs by some days with the place and the season.
 */
export function venusCycle(instant) {
  let count = Math.round((instant - NEAR) / SYNODIC)
  while (inferior(count) + RISING_DAY * DAY > instant) count--
  while (inferior(count + 1) + RISING_DAY * DAY <= instant) count++
  const start = inferior(count) + RISING_DAY * DAY
  const end = inferior(count + 1) + RISING_DAY * DAY
  return { start, end, behind: meeting((start + end) / 2 - RISING_DAY * DAY, 180) }
}

/** Where the instant is in the 584 days of the codex: { day, part (of CODEX), inPart }, days counted from 1. */
export function codexPlace({ start, end }, instant) {
  const day = Math.min(CODEX_DAYS, Math.floor((instant - start) / (end - start) * CODEX_DAYS) + 1)
  let before = 0
  for (let part = 0; ; part++) {
    if (day <= before + CODEX[part].days) return { day, part, inPart: day - before }
    before += CODEX[part].days
  }
}

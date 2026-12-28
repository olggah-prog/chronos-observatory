// Which star the pole of the sky was near in any age, and when Sirius came back before dawn in Egypt.
// The axis of the Earth swings round once in about 26,000 years (precession), so the pole goes round among the stars.
// The poles of the equator and the ecliptic are from J. Vondrák, N. Capitaine, P. Wallace, Astronomy & Astrophysics 534, A22 (2011),
// with the corrigendum 541, C1 (2012), which holds for 200,000 years. tests/test_pole_stars.py compares them with the calculation of the server.
// Years are counted through zero, as everywhere: -2799 is 2800 BC.

import { cross, dot, unit } from './realSky'

const RAD = Math.PI / 180
const SECOND = RAD / 3600

export const FIRST = -12099 // one whole turn, from Vega to Vega
export const LAST = 13700
export const EGYPT_FIRST = -4999
export const EGYPT_LAST = 0
export const MEETING = -2799 // when Thuban was nearest to the pole
export const MEETING_SPAN = [-2899, -2699]

const GIZA = 29.98 // latitude
const SEEN = -10 // height of the Sun when Sirius can be seen for the first time; from the ancient reports of 239 BC and 139 AD
const NEAR_ENOUGH = 7.5 // degrees: beyond that nobody would call it a pole star; our choice

const EQUATOR = {
  steady: [[5453.282155, 0.4252841, -0.00037173, -0.000000152], [-73750.930350, -0.7675452, -0.00018725, 0.000000231]],
  waves: [
    [256.75, -819.940624, 75004.344875, 81491.287984, 1558.515853], [708.15, -8444.676815, 624.033993, 787.163481, 7774.939698],
    [274.20, 2600.009459, 1251.136893, 1251.296102, -2219.534038], [241.45, 2755.175630, -1102.212834, -1257.950837, -2523.969396],
    [2309.00, -167.659835, -2660.664980, -2966.799730, 247.850422], [492.20, 871.855056, 699.291817, 639.744522, -846.485643],
    [396.10, 44.769698, 153.167220, 131.600209, -1393.124055], [288.90, -512.313065, -950.865637, -445.040117, 368.526116],
    [231.10, -819.415595, 499.754645, 584.522874, 749.045012], [1610.00, -538.071099, -145.188210, -89.756563, 444.704518],
    [620.00, -189.793622, 558.116553, 524.429630, 235.934465], [157.87, -402.922932, -23.923029, -13.549067, 374.049623],
    [220.30, 179.516345, -165.405086, -210.157124, -171.330180], [1200.00, -9.814756, 9.344131, -44.919798, -22.899655],
  ],
}
const ECLIPTIC = {
  steady: [[5851.607687, -0.1189000, -0.00028913, 0.000000101], [-1600.886300, 1.1689818, -0.00000020, -0.000000437]],
  waves: [
    [708.15, -5486.751211, -684.661560, 667.666730, -5523.863691], [2309.00, -17.127623, 2446.283880, -2354.886252, -549.747450],
    [1620.00, -617.517403, 399.671049, -428.152441, -310.998056], [492.20, 413.442940, -356.652376, 376.202861, 421.535876],
    [1183.00, 78.614193, -186.387003, 184.778874, -36.776172], [622.00, -180.732815, -316.800070, 335.321713, -145.278396],
    [882.00, -87.676083, 198.296701, -185.138669, -34.744450], [547.00, 46.140315, 101.135679, -120.972830, 22.885731],
  ],
}
const TILT_2000 = 84381.406 * SECOND

function swing({ steady, waves }, year) {
  const t = (year - 2000) / 100
  const sums = steady.map(terms => terms.reduceRight((sum, term) => sum * t + term, 0))
  for (const [period, cosX, cosY, sinX, sinY] of waves) {
    const [c, s] = [Math.cos(2 * Math.PI * t / period), Math.sin(2 * Math.PI * t / period)]
    sums[0] += c * cosX + s * sinX
    sums[1] += c * cosY + s * sinY
  }
  const [x, y] = sums.map(value => value * SECOND)
  return [x, y, Math.sqrt(Math.max(0, 1 - x * x - y * y))]
}

/** The pole of the sky in a year, as a direction in the axes of J2000. */
export const poleOf = year => swing(EQUATOR, year)

function eclipticPoleOf(year) {
  const [p, q, w] = swing(ECLIPTIC, year)
  const [sin, cos] = [Math.sin(TILT_2000), Math.cos(TILT_2000)]
  return [p, -q * cos - w * sin, -q * sin + w * cos]
}

const direction = (ra, dec) => [Math.cos(dec) * Math.cos(ra), Math.cos(dec) * Math.sin(ra), Math.sin(dec)]

// Place for J2000 in hours and degrees, and the motion in milliarcseconds a year, from data/hyg.csv.
function star(name, ra, dec, east, north, text) {
  const [a, d] = [ra * 15 * RAD, dec * RAD]
  const [toEast, toNorth] = [[-Math.sin(a), Math.cos(a), 0], [-Math.sin(d) * Math.cos(a), -Math.sin(d) * Math.sin(a), Math.cos(d)]]
  return { name, text, place: direction(a, d), motion: toEast.map((value, i) => (value * east + toNorth[i] * north) / 1000 * SECOND) }
}
const placeOf = ({ place, motion }, year) => unit(place.map((value, i) => value + motion[i] * (year - 2000)))

// Those with a `text` are the pole stars in the list; the others only tell which star is the nearest.
// Kappa Draconis is left out: about 1300 BC it was a little nearer than Kochab, but it is five times fainter.
export const POLE_STARS = [
  star('Vega', 18.615640, 38.783692, 201.02, 287.46, 'The brightest of all pole stars, but it never comes very close to the pole.'),
  star('Theta Herculis', 17.937550, 37.250539, 2.74, 7.24),
  star('Iota Herculis', 17.657747, 46.006332, -7.17, 3.97),
  star('Pi Herculis', 17.250788, 36.809162, -27.35, 2.70),
  star('Eta Herculis', 16.714933, 38.922254, 35.58, -84.98),
  star('Tau Herculis', 16.329011, 46.313366, -13.15, 39.31, 'A faint star, but it stood almost at the pole itself.'),
  star('Edasich', 15.415494, 58.966065, -8.27, 17.30, 'A star of the Dragon. The pole went past it on the way to Thuban.'),
  star('Thuban', 14.073165, 64.375850, -56.52, 17.19, 'The pole star when the first pyramids were built. It stood nearer to the pole than Polaris ever will. In China it was called the Right Pivot.'),
  star('Kochab', 14.845105, 74.155505, -32.29, 11.91, 'A bright star, but the pole went past it at a distance. In China it was the Emperor, with the whole sky turning round him.'),
  star('Polaris', 2.529750, 89.264109, 44.22, -11.74, 'The pole star of our time. It comes nearest about 2100, and then the pole slowly moves away from it.'),
  star('Errai', 23.655820, 77.632276, -48.85, 127.18, 'The next pole star after Polaris, in Cepheus.'),
  star('Iota Cephei', 22.828020, 66.200408, -66.10, -124.74),
  star('Alfirk', 21.477662, 70.560716, 12.60, 8.73),
  star('Alderamin', 21.309630, 62.585573, 149.91, 48.27, 'The brightest star of Cepheus, and a good pole star of the far future.'),
  star('Eta Cephei', 20.754811, 61.838782, 86.08, 817.89),
  star('Deneb', 20.690532, 45.280338, 1.56, 1.55, 'Very bright, but the pole goes past it at a distance, as it did with Kochab.'),
  star('Delta Cygni', 19.749574, 45.130810, 43.22, 48.44, 'A star in the wing of the Swan.'),
  star('Iota Cygni', 19.495098, 51.729779, 20.92, 128.12),
]
const SIRIUS = star('Sirius', 6.752481, -16.716116, -546.01, -1223.08)

const byName = name => POLE_STARS.find(item => item.name === name)
const apart = (a, b) => Math.acos(Math.max(-1, Math.min(1, dot(a, b)))) / RAD
const distanceOf = (item, year) => apart(placeOf(item, year), poleOf(year))

export const starPlace = (name, year) => placeOf(byName(name), year)
export const thubanDistance = year => distanceOf(byName('Thuban'), year)

/** The star nearest to the pole: { name, text, distance, isPole }. It is no pole star when it is too far away. */
export function nearestStar(year) {
  const pole = poleOf(year)
  const [distance, item] = POLE_STARS.map(item => [apart(placeOf(item, year), pole), item]).reduce((best, next) => next[0] < best[0] ? next : best)
  return { name: item.name, text: item.text, distance, isPole: distance <= NEAR_ENOUGH }
}

/** Ages are only known to tens of years at best, so the years in the picture are round: 2800 BC, 13,600. */
export const roundYear = year => year < 1 ? 1 - Math.max(10, Math.round((1 - year) / 10) * 10) : Math.max(10, Math.round(year / 10) * 10)

/** The pole stars of the whole turn in the order of time: [{ name, year, distance }], each when it is nearest to the pole. */
export const passages = (() => {
  let found = null
  return () => found ??= POLE_STARS.filter(({ text }) => text).flatMap(item => {
    const steps = Array.from({ length: Math.floor((LAST - FIRST) / 50) + 3 }, (_, i) => FIRST - 50 + i * 50)
    const distances = steps.map(year => distanceOf(item, year))
    return steps.flatMap((year, i) => {
      if (!i || i === steps.length - 1 || distances[i] > NEAR_ENOUGH || distances[i] >= distances[i - 1] || distances[i] > distances[i + 1]) return []
      const best = Array.from({ length: 21 }, (_, k) => year - 50 + k * 5).reduce((a, b) => distanceOf(item, b) < distanceOf(item, a) ? b : a)
      const exact = roundYear(best)
      return [{ name: item.name, year: exact, distance: distanceOf(item, exact) }]
    })
  }).sort((a, b) => a.year - b.year)
})()

/**
 * Sirius over Giza in a year: `height` at its highest in the south, in degrees, and `days` from the longest day of the year
 * to the morning when it comes back before dawn. Both are null when it does not rise there.
 */
export function siriusOver(year) {
  const pole = poleOf(year)
  const eclipticPole = eclipticPoleOf(year)
  const equinox = unit(cross(pole, eclipticPole))
  const place = placeOf(SIRIUS, year)
  const dec = Math.asin(dot(place, pole))
  const height = 90 - GIZA + dec / RAD
  const cosine = -Math.tan(GIZA * RAD) * Math.tan(dec)
  if (Math.abs(cosine) >= 1) return { height: null, days: null }
  const ra = Math.atan2(dot(place, cross(pole, equinox)), dot(place, equinox))
  // The point overhead when Sirius rises, and the Sun where it is `SEEN` below the horizon and coming up.
  const turned = ra - Math.acos(cosine)
  const zenith = [Math.cos(GIZA * RAD) * Math.cos(turned), Math.cos(GIZA * RAD) * Math.sin(turned), Math.sin(GIZA * RAD)]
  const tilt = Math.acos(dot(pole, eclipticPole))
  // Along the ecliptic the height of the Sun is a wave: sin(height) = size · cos(longitude - top).
  const [a, b] = [zenith[0], zenith[1] * Math.cos(tilt) + zenith[2] * Math.sin(tilt)]
  const [top, size] = [Math.atan2(b, a), Math.hypot(a, b)]
  const longitude = (top + Math.acos(Math.max(-1, Math.min(1, Math.sin(SEEN * RAD) / size)))) / RAD
  const after = ((longitude - 90 + 90) % 360 + 360) % 360 - 90 // from a quarter of a year before the longest day
  return { height, days: after * 365.2422 / 360 }
}

/** What happened in Egypt, with years that historians give; they can be wrong by a century, the earliest by more. */
export const EGYPT_EVENTS = [
  { year: -3399, name: 'Oldest known temple' },
  { year: -3099, name: 'First kings of all Egypt' },
  { year: -2669, name: 'First pyramid, of Djoser' },
  { year: -2559, name: 'Great Pyramid of Giza' },
  { year: -2349, name: 'Pyramid Texts' },
]
/** When the first day of the Egyptian calendar fell on the return of Sirius, counted back from 139 AD, when it was seen. */
export const NEW_YEARS = [-2779, -1319]

// The map is centred on the pole of the ecliptic, round which the pole of the sky goes. We look up at it, so the pole goes round against the clock.
const CENTRE = eclipticPoleOf(2000)
const TOP = unit(cross(cross(CENTRE, [0, 0, 1]), CENTRE)) // our own time is at the top
const RIGHT = cross(CENTRE, TOP)

/** Where a direction of J2000 is on the map, in degrees from its centre: [x, y], with y down. */
export function onMap(v) {
  const away = apart(v, CENTRE)
  const [x, y] = [dot(v, RIGHT), dot(v, TOP)]
  const length = Math.hypot(x, y) || 1
  return [x / length * away, -y / length * away]
}

/** The way of the pole on the map: [{ year, at }], every hundred years. */
export const poleWay = (() => {
  let way = null
  return () => way ??= Array.from({ length: Math.round((LAST - FIRST) / 100) + 1 }, (_, i) => FIRST + i * 100).map(year => ({ year, at: onMap(poleOf(year)) }))
})()

/** The year in which the pole is nearest to a point of the map. */
export const yearAt = ([x, y]) => poleWay().reduce((best, item) => Math.hypot(item.at[0] - x, item.at[1] - y) < Math.hypot(best.at[0] - x, best.at[1] - y) ? item : best).year

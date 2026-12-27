// The Jyotish chart: signs as houses, periods of the planets, and where things stand in the two kinds of squares.
// The places come from jyotish.py, in the zodiac of Lahiri.

import { ZODIAC_META } from './planets'
import { SIGN_FACTS } from '../data/facts'

const DAY = 86400000
const NAKSHATRA = 360 / 27
const PADA = NAKSHATRA / 4

const modulo = (value, by) => ((value % by) + by) % by

export const SIGNS = ZODIAC_META.map(({ name }) => name)
export const SIGN_SANSKRIT = ['Mesha', 'Vrishabha', 'Mithuna', 'Karka', 'Simha', 'Kanya', 'Tula', 'Vrishchika', 'Dhanu', 'Makara', 'Kumbha', 'Mina']

// In the order of jyotish.py. `exalted` is a number of a sign, and the sign opposite is that of the fall. `looks` are the houses that
// a graha aspects, counted from its own as the first. For the nodes the schools do not agree on either.
export const GRAHAS = {
  Sun: { sanskrit: 'Surya', means: 'the self, the father, authority', exalted: 0, looks: [7] },
  Moon: { sanskrit: 'Chandra', means: 'the mind, the mother, feelings', exalted: 1, looks: [7] },
  Mars: { sanskrit: 'Mangala', means: 'strength, courage, brothers and sisters', exalted: 9, looks: [4, 7, 8] },
  Mercury: { sanskrit: 'Budha', means: 'speech, learning, trade', exalted: 5, looks: [7] },
  Jupiter: { sanskrit: 'Guru', means: 'wisdom, teachers, children', exalted: 3, looks: [5, 7, 9] },
  Venus: { sanskrit: 'Shukra', means: 'love, beauty, comfort', exalted: 11, looks: [7] },
  Saturn: { sanskrit: 'Shani', means: 'labour, patience, delay', exalted: 6, looks: [3, 7, 10] },
  NNode: { sanskrit: 'Rahu', means: 'desire, the foreign, the unusual', looks: [] },
  SNode: { sanskrit: 'Ketu', means: 'letting go, the past, insight', looks: [] },
}

export const HOUSE_MEANINGS = [
  'the body, character, the beginning of life', 'family, speech, possessions', 'courage, brothers and sisters, own effort', 'home, mother, peace of heart',
  'children, creativity, understanding', 'illness, debts, rivals, service', 'marriage and partners', 'lifespan, sudden change, what is hidden',
  'fortune, father, teachers, faith', 'work and standing in the world', 'gains, friends, wishes', 'losses, solitude, sleep, liberation',
]

export const signOf = longitude => Math.floor(modulo(longitude, 360) / 30)
/** The sign in the ninth part of a sign, the navamsha. */
export const ninthOf = longitude => Math.floor(modulo(longitude, 360) / (10 / 3) + 1e-9) % 12
export const degreeOf = longitude => Math.floor(modulo(longitude, 360) % 30)
export const degreeText = longitude => {
  const minutes = Math.floor(modulo(longitude, 360) % 30 * 60 + 1e-6)
  return `${Math.floor(minutes / 60)}°${String(minutes % 60).padStart(2, '0')}′`
}
export const houseIn = (sign, first) => modulo(sign - first, 12) + 1
export const lordOf = sign => SIGN_FACTS[SIGNS[sign]].ruler
export const signsRuledBy = name => SIGNS.map((_, sign) => sign).filter(sign => lordOf(sign) === name)

/** Which nakshatra from 0 to 26, and which quarter from 1 to 4. */
export function nakshatraOf(longitude) {
  const at = modulo(longitude, 360)
  const index = Math.floor(at / NAKSHATRA + 1e-9) % 27
  return { index, pada: Math.min(4, Math.floor((at - index * NAKSHATRA) / PADA + 1e-9) + 1), lord: DASHAS[index % 9].lord }
}

/** What the sign does for a graha, or null. */
export function dignityOf(name, sign) {
  const { exalted } = GRAHAS[name]
  if (sign === exalted) return 'Exalted here, at its strongest'
  if (exalted !== undefined && sign === (exalted + 6) % 12) return 'In its fall here, at its weakest'
  return lordOf(sign) === name ? 'In its own sign' : null
}

/** The signs that a graha in this sign looks at. */
export const looksAt = (name, sign) => GRAHAS[name].looks.map(house => (sign + house - 1) % 12)

// Vimshottari, 120 years: each period is divided among all nine in the same proportion, beginning with its own lord.
export const DASHAS = [
  { lord: 'SNode', years: 7 }, { lord: 'Venus', years: 20 }, { lord: 'Sun', years: 6 }, { lord: 'Moon', years: 10 }, { lord: 'Mars', years: 7 },
  { lord: 'NNode', years: 18 }, { lord: 'Jupiter', years: 16 }, { lord: 'Saturn', years: 19 }, { lord: 'Mercury', years: 17 },
]
const CYCLE = 120
const YEAR = 365.25 * DAY

/** The nine parts of a period of `lord`: { lord, start, end } in milliseconds. */
export function partsOf({ lord, start, end }) {
  const first = DASHAS.findIndex(item => item.lord === lord)
  let at = start
  return DASHAS.map((_, i) => {
    const { lord: own, years } = DASHAS[(first + i) % 9]
    const part = { lord: own, start: at, end: i === 8 ? end : at + (end - start) * years / CYCLE }
    at = part.end
    return part
  })
}

/** The nine great periods from the one in which the birth falls. `dasha` is from jyotish.py. */
export function greatPeriods(birth, dasha) {
  const start = birth - dasha.began_days_before * DAY
  return partsOf({ lord: dasha.lord, start, end: start + CYCLE * YEAR })
}

export const partAt = (parts, instant) => parts.find(({ start, end }) => instant >= start && instant < end) || parts.at(-1)

// Years of the great circle of periods that have passed when the Moon is there.
function yearsAt(moon) {
  const passed = moon / NAKSHATRA
  const whole = Math.floor(passed)
  const before = DASHAS.slice(0, modulo(whole, 9)).reduce((sum, { years }) => sum + years, 0)
  return Math.floor(whole / 9) * CYCLE + before + (passed - whole) * DASHAS[modulo(whole, 9)].years
}

/** By how many years the periods can be off when the clock time can be off by so many hours. */
export function yearsOff(moon, hours) {
  const away = moon.speed * hours / 24
  return Math.max(yearsAt(moon.longitude + away) - yearsAt(moon.longitude), yearsAt(moon.longitude) - yearsAt(moon.longitude - away))
}

// The squares, 600 units wide. `points` is the outline of each of the twelve places, `sign` where the symbol of its sign is,
// `outside` where the planets of the day stand, beside the place, and `rows` how the planets of the birth are put into it.

export const SIZE = 600
const CELL = SIZE / 4
const HALF = SIZE / 2

// In a place of the given shape: up to so many symbols, in rows of { count, along, across } around the middle of its outer side.
// `across` is counted from the edge inwards and `along` is the distance between two symbols.
const TRIANGLE = {
  flat: [[4, [[4, 46]]], [6, [[4, 38], [2, 86]]], [10, [[5, 32], [3, 70], [2, 100]]]],
  upright: [[3, [[3, 40]]], [6, [[4, 34], [2, 82]]], [10, [[5, 28], [3, 66], [2, 100]]]],
}
const DIAMOND = [[4, [[4, 138]]], [8, [[4, 112], [4, 166]]], [10, [[3, 88], [4, 134], [3, 180]]]]
const SQUARE = [[3, [[3, 86]]], [6, [[3, 64], [3, 114]]], [10, [[3, 48], [4, 86], [3, 124]]]]

/** Where `count` symbols stand in a place: [{ x, y }], and how large they are. */
export function placesIn({ shape, middle, side }, count) {
  const [most, rows] = (side && shape === 'triangle' ? TRIANGLE[side.x ? 'upright' : 'flat'] : shape === 'diamond' ? DIAMOND : SQUARE).find(([limit]) => count <= limit) || SQUARE.at(-1)
  const scale = most === 10 ? 0.8 : 1
  const step = (shape === 'triangle' && !side.x ? 43 : 46) * (most === 10 ? 0.82 : 1)
  // Two rows share what there is, so that one symbol is not left alone.
  let left = count
  const room = rows.reduce((sum, [capacity]) => sum + capacity, 0)
  return {
    scale,
    at: rows.flatMap(([capacity, across], i) => {
      const own = i === rows.length - 1 ? left : Math.min(left, capacity, Math.ceil(count * capacity / room))
      left -= own
      return Array.from({ length: own }, (_, j) => {
        const along = (j - (own - 1) / 2) * step
        if (shape !== 'triangle') return { x: middle.x + along, y: middle.y + across }
        return side.x ? { x: middle.x + side.x * across, y: middle.y + along } : { x: middle.x + along, y: middle.y + side.y * across - (side.y < 0 ? 12 : 0) }
      })
    }),
  }
}

const OUT = 26 // from the square to the planets of the day

function northPlaces() {
  const [Q, T] = [CELL, 3 * CELL]
  const triangle = (a, b, apex, side, outside) => ({
    shape: 'triangle', points: [a, b, apex], side, middle: { x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2 },
    sign: { x: apex[0] - side.x * 26, y: apex[1] - side.y * 26 }, outside,
  })
  const diamond = (x, y, sign, outside) => ({ shape: 'diamond', points: [[x, y - Q], [x + Q, y], [x, y + Q], [x - Q, y]], middle: { x, y: y - Q }, sign, outside })
  const [down, up, right, left] = [{ x: 0, y: 1 }, { x: 0, y: -1 }, { x: 1, y: 0 }, { x: -1, y: 0 }]
  const outside = (x, y) => ({ x, y })
  // The first house is at the top in the middle, and the others follow to the left.
  return [
    diamond(HALF, Q, { x: HALF, y: HALF - 28 }, outside(HALF, -OUT)),
    triangle([0, 0], [HALF, 0], [Q, Q], down, outside(Q - 12, -OUT)),
    triangle([0, 0], [0, HALF], [Q, Q], right, outside(-OUT, Q - 12)),
    diamond(Q, HALF, { x: HALF - 28, y: HALF }, outside(-OUT, HALF)),
    triangle([0, HALF], [0, SIZE], [Q, T], right, outside(-OUT, T + 12)),
    triangle([0, SIZE], [HALF, SIZE], [Q, T], up, outside(Q - 12, SIZE + OUT)),
    diamond(HALF, T, { x: HALF, y: HALF + 28 }, outside(HALF, SIZE + OUT)),
    triangle([HALF, SIZE], [SIZE, SIZE], [T, T], up, outside(T + 12, SIZE + OUT)),
    triangle([SIZE, HALF], [SIZE, SIZE], [T, T], left, outside(SIZE + OUT, T + 12)),
    diamond(T, HALF, { x: HALF + 28, y: HALF }, outside(SIZE + OUT, HALF)),
    triangle([SIZE, 0], [SIZE, HALF], [T, Q], left, outside(SIZE + OUT, Q - 12)),
    triangle([HALF, 0], [SIZE, 0], [T, Q], down, outside(T + 12, -OUT)),
  ]
}

// Aries is second in the upper row, and the others follow to the right around the square.
const SOUTH = [[1, 0], [2, 0], [3, 0], [3, 1], [3, 2], [3, 3], [2, 3], [1, 3], [0, 3], [0, 2], [0, 1], [0, 0]]

function southPlaces() {
  return SOUTH.map(([column, row]) => {
    const [x, y] = [column * CELL, row * CELL]
    const outside = row === 0 ? { x: x + CELL / 2, y: -OUT } : row === 3 ? { x: x + CELL / 2, y: SIZE + OUT } : { x: column ? SIZE + OUT : -OUT, y: y + CELL / 2 }
    return { shape: 'square', points: [[x, y], [x + CELL, y], [x + CELL, y + CELL], [x, y + CELL]], middle: { x: x + CELL / 2, y }, sign: { x: x + CELL - 20, y: y + 20 }, outside }
  })
}

const NORTH_PLACES = northPlaces()
const SOUTH_PLACES = southPlaces()

/** The place of a sign on the paper. In the north the houses stand still and the signs move, in the south it is the other way round. */
export const placeOf = (style, sign, first) => style === 'north' ? NORTH_PLACES[houseIn(sign, first) - 1] : SOUTH_PLACES[sign]

/** Where the planets of the day stand beside a place: along the edge, in rows of `most` going outwards. */
export function placesBeside({ outside }, count, most = 4) {
  const upright = outside.x < 0 || outside.x > SIZE
  const out = { x: outside.x < 0 ? -1 : outside.x > SIZE ? 1 : 0, y: outside.y < 0 ? -1 : outside.y > SIZE ? 1 : 0 }
  return Array.from({ length: count }, (_, i) => {
    const row = Math.floor(i / most)
    const inRow = Math.min(most, count - row * most)
    const along = (i % most - (inRow - 1) / 2) * 29
    return { x: outside.x + (upright ? out.x * row * 27 : along), y: outside.y + (upright ? along : out.y * row * 27) }
  })
}

// What was chosen in the window, kept only in this browser. Storage can be turned off.
const KEY = 'chronos.jyotish'

export function loadStyle() {
  try {
    return localStorage.getItem(KEY) === 'south' ? 'south' : 'north'
  } catch {
    return 'north'
  }
}

export function saveStyle(style) {
  try {
    localStorage.setItem(KEY, style)
  } catch {
    // Chosen only for this visit.
  }
}

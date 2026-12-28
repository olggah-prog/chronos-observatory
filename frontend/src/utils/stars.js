import { MORE_STAR_NAMES } from '../data/facts'
import { brightStar } from './brightness'

const BRIGHT_MAGNITUDE = 1.5 // the smaller the magnitude, the brighter the star
const ROYAL_STARS = ['Aldebaran', 'Regulus', 'Antares', 'Fomalhaut']

// B−V colour index from data/hyg.csv: below 0 for blue stars, about 0.8 for yellow, above 1.5 for red.
// Betelgeuse varies and has 1.50 there; 1.85 is its usual value. The Beehive has the middle value
// of its twelve brightest stars.
const COLOR_INDEX = {
  Achernar: -0.158,
  Acrab: -0.065,
  Aldebaran: 1.538,
  Algenib: -0.19,
  Algorab: -0.012,
  Alkaid: -0.099,
  Altair: 0.221,
  Antares: 1.865,
  Arcturus: 1.239,
  Beehive: 0.22,
  Betelgeuse: 1.85,
  Canopus: 0.164,
  Capella: 0.795,
  Castor: 0.034,
  Dabih: 0.79,
  Deneb: 0.092,
  'Deneb Algedi': 0.18,
  Denebola: 0.09,
  Fomalhaut: 0.145,
  Hamal: 1.151,
  Markab: -0.002,
  Mirach: 1.576,
  Nunki: -0.134,
  Pleiades: -0.086,
  Pollux: 0.991,
  Procyon: 0.432,
  Regulus: -0.087,
  Rigel: -0.03,
  Sargas: 0.406,
  Scheat: 1.655,
  Shaula: -0.231,
  Sirius: 0.009,
  Spica: -0.235,
  Vega: -0.001,
  Vindemiatrix: 0.934,
  Zubenelgenubi: 0.147,
  Zubeneshamali: -0.071,
  // Those shown only when they are chosen.
  Sheratan: 0.165,
  Bharani: -0.1,
  Mesarthim: -0.047,
  Botein: 1.033,
  Elnath: -0.13,
  Tianguan: -0.148,
  Chamukuy: 0.179,
  Ain: 1.014,
  'Prima Hyadum': 0.981,
  'Secunda Hyadum': 0.983,
  Alhena: 0.001,
  Tejat: 1.621,
  Mebsuta: 1.377,
  Propus: 1.6,
  Alzirr: 0.443,
  Wasat: 0.374,
  Mekbuda: 0.899,
  Tarf: 1.481,
  'Asellus Australis': 1.083,
  Acubens: 0.141,
  'Asellus Borealis': 0.01,
  Tegmine: 0.531,
  Algieba: 1.128,
  Zosma: 0.128,
  'Ras Elased Australis': 0.808,
  Chertan: -0.003,
  Adhafera: 0.307,
  Subra: 0.516,
  Rasalas: 1.222,
  Alterf: 1.541,
  Porrima: 0.368,
  Heze: 0.114,
  Minelauva: 1.571,
  Zavijava: 0.518,
  Zaniah: 0.026,
  Syrma: 0.511,
  Kang: 1.323,
  Khambalia: 0.128,
  Brachium: 1.674,
  Zubenelhakrabi: 1.007,
  Dschubba: -0.117,
  Larawag: 1.144,
  Girtab: -0.171,
  Lesath: -0.179,
  Paikauhale: -0.206,
  Alniyat: 0.299,
  Fang: -0.18,
  Xamidimura: -0.2,
  Pipirima: -0.21,
  Iklil: -0.199,
  Jabbah: 0.076,
  Rasalhague: 0.155,
  Sabik: 0.059,
  'Yed Prior': 1.584,
  Cebalrai: 1.168,
  'Yed Posterior': 0.966,
  Marfik: 0.022,
  'Kaus Australis': -0.031,
  Ascella: 0.062,
  'Kaus Media': 1.38,
  'Kaus Borealis': 1.025,
  Albaldah: 0.377,
  Alnasl: 0.981,
  Polis: 0.195,
  Rukbat: -0.105,
  'Arkab Prior': -0.085,
  'Arkab Posterior': 0.35,
  Terebellum: 0.748,
  Ainalrami: 1.412,
  Algedi: 0.883,
  Nashira: 0.32,
  Alshat: -0.047,
  Sadalsuud: 0.828,
  Sadalmelik: 0.969,
  Skat: 0.066,
  Albali: 0,
  Sadachbia: -0.057,
  Ancha: 0.979,
  Situla: 1.14,
  Alpherg: 0.974,
  Alrescha: 0.024,
  Torcular: 0.942,
  Fumalsamakah: -0.115,
  Revati: 0.32,
}

// The colour for a colour index, with the real hues made stronger so that they show in small dots.
const COLOR_SCALE = [
  [-0.24, [72, 168, 255]],
  [-0.087, [92, 200, 255]],
  [0, [172, 222, 255]],
  [0.145, [245, 247, 255]],
  [0.43, [255, 243, 200]],
  [0.8, [255, 218, 104]],
  [1.2, [255, 174, 74]],
  [1.538, [255, 138, 60]],
  [1.865, [255, 79, 69]],
]

// Algol is burgundy by choice; in the sky it is blue-white.
const CHOSEN_COLORS = { Algol: 'rgb(190,36,82)' }
const CHOSEN_BRIGHT_COLORS = { Algol: 'rgb(222,14,82)' } // stays burgundy, not pink

export const starColor = (star, brightness) => brightStar(usualColor(star), brightness, CHOSEN_BRIGHT_COLORS[star.name])

function usualColor(star) {
  if (CHOSEN_COLORS[star.name]) return CHOSEN_COLORS[star.name]
  const index = COLOR_INDEX[star.name] ?? 0.145 // white when the colour is not known
  const above = Math.max(1, COLOR_SCALE.findIndex(([value]) => value >= index))
  const [low, lowColor] = COLOR_SCALE[above - 1]
  const [high, highColor] = COLOR_SCALE[above]
  const part = (index - low) / (high - low)
  return `rgb(${lowColor.map((channel, i) => Math.round(channel + (highColor[i] - channel) * part)).join(',')})`
}

export const CIRCLE_R = 4.7 // around royal stars and star clusters
// A star cluster is drawn as several dots: x, y and radius of each.
const STAR_CLUSTERS = {
  // Seven dots in a circle. Their places show a cluster, not a map of it.
  Beehive: {
    circle: true,
    dots: [[0.1, 0.1], [-2.3, -1.3], [0.2, -2.7], [2.5, -1], [2, 1.9], [-0.5, 2.8], [-2.7, 1.2]].map(([x, y]) => [x, y, 0.75]),
  },
  // As in the sky, north up and east left: Alcyone, Atlas, Electra, Maia, Merope, Taygeta, Celaeno.
  Pleiades: {
    dots: [[-1.3, 1.1, 1.3], [-5.9, 1.8, 0.95], [5.8, 1, 0.95], [3.2, -2, 0.9], [1.8, 3, 0.85], [4.9, -3.2, 0.8], [6, -1.1, 0.55]],
  },
}
const PLEIADES_R = 6.9
const UNITS_PER_DEGREE = 3.2 // along the middle of the star ring
const GAP = 0.8

export const isBright = star => star.magnitude < BRIGHT_MAGNITUDE
export const isRoyal = star => ROYAL_STARS.includes(star.name)
export const clusterDots = star => STAR_CLUSTERS[star.name]?.dots
export const isCluster = star => star.name in STAR_CLUSTERS
export const hasCircle = star => isRoyal(star) || Boolean(STAR_CLUSTERS[star.name]?.circle)

// The dot grows smoothly with the brightness: about 4 for Sirius, 2.8 for Capella, 1.5 for the faintest.
export const starDotRadius = star => 0.55 + 2.3 * 10 ** (-0.122 * star.magnitude)

// Sirius, the brightest star of the sky, is a seven-pointed star instead of a dot.
const SIRIUS_R = 6.6
export const isSirius = star => star.name === 'Sirius'
export const siriusPoints = (x, y, grow) => Array.from({ length: 14 }, (_, i) => {
  const r = (i % 2 ? SIRIUS_R / 2 : SIRIUS_R) + grow
  return `${x + r * Math.sin(i * Math.PI / 7)},${y - r * Math.cos(i * Math.PI / 7)}`
}).join(' ')

// How far the mark of a star reaches from its middle.
export function outerRadius(star) {
  if (hasCircle(star)) return CIRCLE_R
  if (isSirius(star)) return SIRIUS_R
  return isCluster(star) ? PLEIADES_R : starDotRadius(star)
}

const isLarge = star => isRoyal(star) || isCluster(star)

const OFFSETS = [0, 4.5, -4.5, 6.6, -6.6, 2.2, -2.2] // the first that is good enough is taken
const unitsApart = (a, b) => Math.abs(((a.longitude - b.longitude + 540) % 360) - 180) * UNITS_PER_DEGREE

function wouldTouch(a, b) {
  return unitsApart(a, b) < outerRadius(a) + outerRadius(b) + GAP
}

/**
 * Stars lie along the middle of the ring. Neighbours that would touch are moved to its opposite
 * sides by `offset`, except royal stars and clusters: their marks fit only in the middle, so the other
 * star moves further. Sirius is large too, but it moves a little, to make room for Canopus.
 * The longitudes are not changed. The usual stars stay where they are when others are chosen: those take the
 * freest place that is left beside them.
 */
export function placeStars(stars) {
  const isMore = star => MORE_STAR_NAMES.includes(star.name)
  const placed = placeUsualStars(stars.filter(star => !isMore(star)))
  for (const star of stars.filter(isMore).sort((a, b) => a.magnitude - b.magnitude)) {
    const room = offset => Math.min(GAP, ...placed.map(other =>
      Math.hypot(unitsApart(star, other), offset - other.offset) - outerRadius(star) - outerRadius(other)))
    const offset = OFFSETS.reduce((best, next) => room(next) > room(best) ? next : best)
    placed.push({ ...star, offset })
  }
  return placed
}

function placeUsualStars(stars) {
  const sorted = [...stars].sort((a, b) => a.longitude - b.longitude)
  // Start after a gap, so that 0° does not split a pair.
  const start = Math.max(0, sorted.findIndex((star, i) => !wouldTouch(star, sorted.at(i - 1))))
  const ordered = [...sorted.slice(start), ...sorted.slice(0, start)]
  let side = 1
  return ordered.map((star, i) => {
    const previous = i > 0 && wouldTouch(ordered[i - 1], star) ? ordered[i - 1] : null
    const next = i < ordered.length - 1 && wouldTouch(star, ordered[i + 1]) ? ordered[i + 1] : null
    side = previous ? -side : 1
    if (isLarge(star) || !(previous || next)) return { ...star, offset: 0 }
    if (isSirius(star)) return { ...star, offset: side * 3.6 }
    const besideLarge = [previous, next].some(other => other && (isLarge(other) || isSirius(other)))
    return { ...star, offset: side * (besideLarge ? 6.6 : 4.5) }
  })
}

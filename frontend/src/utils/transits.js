import { POINTS } from './points'
import { t } from '../i18n'

// Transits: the planets of a chosen moment around a birth chart that stands still.
// Only longitudes that the server has calculated are compared here.
// In a synastry the planets of a second person take the place of the moving ones, and nothing moves.

export const TRANSIT_ORBS = [1, 2, 3, 5] // degrees; the person chooses one, the first is the usual
export const USUAL_SYNASTRY_ORB = 3
const WIDEST_MINOR_ORB = 1

const ANGLE_OF = {
  conjunction: 0, sextile: 60, square: 90, trine: 120, opposition: 180,
  semisextile: 30, semisquare: 45, quintile: 72, sesquiquadrate: 135, biquintile: 144, quincunx: 150,
}
const MAJOR = ['conjunction', 'sextile', 'square', 'trine', 'opposition']

// As in the birth chart itself, the angles, the South Node and calculated points take part only in conjunctions.
const ANGLES = ['ASC', 'DSC', 'MC', 'IC']
const CONJUNCTION_ONLY = ['SNode', ...ANGLES, ...POINTS]
const NODES = ['NNode', 'SNode']

// Birth planets have names of their own on the wheel, where the same planet is there twice.
const NATAL = 'natal:'
export const natalName = name => NATAL + name
export const isNatal = name => name.startsWith(NATAL)
export const plainName = name => isNatal(name) ? name.slice(NATAL.length) : name
/**
 * How a planet is called in the text. With transits: "birth Moon", and "Moon" for the moving one. In a synastry `pair` has
 * the names of both people, { inner, outer }: "Moon (Marie Curie)". The angles are only those of the inner chart.
 */
export const spokenName = (name, pair) => pair && !ANGLES.includes(name) ? `${plainName(name)} (${isNatal(name) ? pair.inner : pair.outer})`
  : isNatal(name) ? t`birth ${plainName(name)}` : name

export const minorOrb = orb => Math.min(orb, WIDEST_MINOR_ORB)

// Parallels and contraparallels, as on the server. The South Node mirrors the North Node, so it has none.
function declinationAspect(planet, target, orb) {
  if ([planet.name, target.name].includes('SNode') || target.declination === undefined) return []
  const distance = Math.abs(Math.abs(planet.declination) - Math.abs(target.declination))
  if (!(distance <= minorOrb(orb))) return []
  const type = planet.declination < 0 === target.declination < 0 ? 'parallel' : 'contraparallel'
  return [{ planet1: planet.name, planet2: target.key, type, declination1: planet.declination, declination2: target.declination, orb: distance }]
}

const apart = (a, b) => Math.abs(((a - b) % 360 + 540) % 360 - 180)

/** Aspects from moving planets (`planet1`) to birth planets and angles (`planet2`), like those of the server. */
export function transitAspects(planets, natalPlanets, angles, orb) {
  const targets = [
    ...natalPlanets.map(({ name, longitude, declination }) => ({ name, key: natalName(name), longitude, declination })),
    ...Object.entries(angles).map(([name, longitude]) => ({ name: name.toUpperCase(), key: name.toUpperCase(), longitude })),
  ]
  return planets.flatMap(planet => targets.flatMap(target => {
    // Aspects between the nodes come in pairs that say the same, so one pair is enough.
    if (NODES.includes(planet.name) && NODES.includes(target.name) && (planet.name !== 'NNode' || target.name !== 'NNode')) return []
    const onlyConjunction = [planet.name, target.name].some(name => CONJUNCTION_ONLY.includes(name))
    const separation = apart(planet.longitude, target.longitude)
    const byLongitude = Object.entries(ANGLE_OF).flatMap(([type, angle]) => {
      if (onlyConjunction && type !== 'conjunction') return []
      // Opposite one node is on the other one, and that conjunction is shown already.
      if (type === 'opposition' && NODES.includes(planet.name) !== NODES.includes(target.name)) return []
      const distance = Math.abs(separation - angle)
      if (distance > (MAJOR.includes(type) ? orb : minorOrb(orb))) return []
      return [{ planet1: planet.name, planet2: target.key, type, angle, separation, orb: distance }]
    })
    return [...byLongitude, ...declinationAspect(planet, target, orb)]
  }))
}

/** The birth house in which a longitude is. */
export function houseOf(longitude, houses) {
  const norm = degrees => (degrees % 360 + 360) % 360
  return houses.find(({ cusp }, i) => norm(longitude - cusp) < norm(houses[(i + 1) % houses.length].cusp - cusp))?.number
}

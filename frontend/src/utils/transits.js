import { declinationAspects, longitudeAspects } from './orbs'
import { POINTS } from './points'
import { t } from '../i18n'

// Transits: the planets of a chosen moment around a birth chart that stands still.
// Only longitudes that the server has calculated are compared here.
// In a synastry the planets of a second person take the place of the moving ones, and nothing moves.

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

/** Aspects from moving planets (`planet1`) to birth planets and angles (`planet2`), like those of the server. */
export function transitAspects(planets, natalPlanets, angles, orbs) {
  const targets = [
    ...natalPlanets.map(({ name, longitude, declination }) => ({ name, key: natalName(name), longitude, declination })),
    ...Object.entries(angles).map(([name, longitude]) => ({ name: name.toUpperCase(), key: name.toUpperCase(), longitude })),
  ]
  return planets.flatMap(planet => targets.flatMap(target => {
    // Aspects between the nodes come in pairs that say the same, so one pair is enough.
    if (NODES.includes(planet.name) && NODES.includes(target.name) && (planet.name !== 'NNode' || target.name !== 'NNode')) return []
    const onlyConjunction = [planet.name, target.name].some(name => CONJUNCTION_ONLY.includes(name))
    const byLongitude = longitudeAspects(planet.longitude, target.longitude, orbs, onlyConjunction)
      // Opposite one node is on the other one, and that conjunction is shown already.
      .filter(({ type }) => type !== 'opposition' || NODES.includes(planet.name) === NODES.includes(target.name))
    // Angles, points and planets moved by solar arc have no declination here, and the South Node mirrors the North Node.
    const hasDeclination = ![planet.declination, target.declination].includes(undefined) && ![planet.name, target.name].includes('SNode')
    return [...byLongitude, ...(hasDeclination ? declinationAspects(planet.declination, target.declination, orbs) : [])]
      .map(aspect => ({ planet1: planet.name, planet2: target.key, ...aspect }))
  }))
}

/** The birth house in which a longitude is. */
export function houseOf(longitude, houses) {
  const norm = degrees => (degrees % 360 + 360) % 360
  return houses.find(({ cusp }, i) => norm(longitude - cusp) < norm(houses[(i + 1) % houses.length].cusp - cusp))?.number
}

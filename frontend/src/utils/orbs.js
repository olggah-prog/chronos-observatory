import { signedArc } from './angles'
import { DECLINATION_ASPECTS, MAJOR_ASPECTS, MINOR_ASPECTS, isByDeclination } from './aspects'

export const ORBS = Array.from({ length: 20 }, (_, i) => i + 1) // degrees, to choose from for each aspect

export const each = (types, orb) => Object.fromEntries(types.map(type => [type, orb]))
// For each kind of chart. Those of one chart are the same as in the answer of the server, see MAJOR_ASPECTS in sky_engine.py.
export const USUAL_ORBS = {
  one: { conjunction: 10, opposition: 8, trine: 6, square: 6, sextile: 4, ...each(MINOR_ASPECTS, 2), ...each(DECLINATION_ASPECTS, 1) },
  transits: each([...MAJOR_ASPECTS, ...MINOR_ASPECTS, ...DECLINATION_ASPECTS], 1),
  directed: each([...MAJOR_ASPECTS, ...MINOR_ASPECTS, ...DECLINATION_ASPECTS], 1), // progressions and solar arcs
  synastry: { ...each(MAJOR_ASPECTS, 3), ...each([...MINOR_ASPECTS, ...DECLINATION_ASPECTS], 1) },
}

const ANGLE_OF = {
  conjunction: 0, sextile: 60, square: 90, trine: 120, opposition: 180,
  semisextile: 30, semisquare: 45, quintile: 72, sesquiquadrate: 135, biquintile: 144, quincunx: 150,
}

/** How far two planets of a chart are from an exact aspect of this type, in degrees. */
export function orbNow(planets, { planet1, planet2, type }) {
  const [one, other] = [planet1, planet2].map(name => planets.find(planet => planet.name === name).longitude)
  return Math.abs(Math.abs(signedArc(other - one)) - ANGLE_OF[type])
}

/** All aspects by longitude that two places can be in with the orbs in `orbs`: { type, angle, separation, orb }. */
export function longitudeAspects(from, to, orbs, onlyConjunction) {
  const separation = Math.abs(signedArc(to - from))
  return Object.entries(ANGLE_OF).filter(([type]) => !onlyConjunction || type === 'conjunction')
    .map(([type, angle]) => ({ type, angle, separation, orb: Math.abs(separation - angle) }))
    .filter(({ type, orb }) => orb <= orbs[type])
}

/** The parallel or contraparallel of two bodies, if there is one. */
export function declinationAspects(first, second, orbs) {
  const orb = Math.abs(Math.abs(first) - Math.abs(second))
  const type = first < 0 === second < 0 ? 'parallel' : 'contraparallel'
  return orb <= orbs[type] ? [{ type, declination1: first, declination2: second, orb }] : []
}

/** Aspects of one chart, between the same bodies and in the same form as those of the server. */
export function chartAspects(planets, angles, orbs) {
  const targets = [...planets, ...Object.entries(angles).map(([name, longitude]) => ({ name: name.toUpperCase(), longitude, isAngle: true }))]
  return planets.flatMap((first, i) => targets.slice(i + 1).flatMap(second => {
    if (first.name === 'NNode' && second.name === 'SNode') return []
    // The angles and the South Node, which mirrors the North Node, take part only in conjunctions.
    const onlyConjunction = second.isAngle || [first.name, second.name].includes('SNode')
    return [
      ...longitudeAspects(first.longitude, second.longitude, orbs, onlyConjunction),
      ...(onlyConjunction ? [] : declinationAspects(first.declination, second.declination, orbs)),
    ].map(aspect => ({ planet1: first.name, planet2: second.name, ...aspect }))
  }))
}

/**
 * With wide orbs a pair can be within reach of two aspects, of a sextile and a square for one. Only the closest major one counts,
 * and the closest of the minor ones that are switched on.
 */
export function onlyClosest(aspects, shown) {
  const groupOf = ({ planet1, planet2, type }) => `${planet1}|${planet2}|${MAJOR_ASPECTS.includes(type)}`
  const closest = new Map()
  for (const aspect of aspects) {
    if (isByDeclination(aspect.type) || !(MAJOR_ASPECTS.includes(aspect.type) || shown.includes(aspect.type))) continue
    const group = groupOf(aspect)
    if (!(closest.get(group) <= aspect.orb)) closest.set(group, aspect.orb)
  }
  return aspects.filter(aspect => isByDeclination(aspect.type) || !(closest.get(groupOf(aspect)) < aspect.orb))
}

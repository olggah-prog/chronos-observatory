import { signedArc } from './angles'

export const ORBS = [1, 2, 3, 4, 5, 6, 7, 8, 10, 12, 15, 20] // degrees, to choose from
// For each kind of chart. Without a number, every major aspect has the orb that the server gives it (MAJOR_ASPECTS in sky_engine.py).
export const USUAL_ORBS = { one: null, transits: 1, synastry: 3 }
export const WIDEST_USUAL_ORB = 10

const MAJOR_ANGLES = { conjunction: 0, sextile: 60, square: 90, trine: 120, opposition: 180 }

/**
 * The major aspect that two places `separation` degrees apart are nearest to: { type, angle, distance }. With an orb of more than 15°
 * they can be within reach of two, a sextile and a square for one, and only the closer one counts.
 */
export function nearestMajor(separation) {
  return Object.entries(MAJOR_ANGLES).map(([type, angle]) => ({ type, angle, distance: Math.abs(separation - angle) }))
    .reduce((best, next) => next.distance < best.distance ? next : best)
}

/** Major aspects of one chart with the same orb for all, between the same bodies and in the same form as those of the server. */
export function majorAspects(planets, angles, orb) {
  const targets = [...planets, ...Object.entries(angles).map(([name, longitude]) => ({ name: name.toUpperCase(), longitude, isAngle: true }))]
  return planets.flatMap((first, i) => targets.slice(i + 1).flatMap(second => {
    if (first.name === 'NNode' && second.name === 'SNode') return []
    const separation = Math.abs(signedArc(second.longitude - first.longitude))
    const { type, angle, distance } = nearestMajor(separation)
    // The angles and the South Node take part only in conjunctions.
    if (distance > orb || (type !== 'conjunction' && (second.isAngle || [first.name, second.name].includes('SNode')))) return []
    return [{ planet1: first.name, planet2: second.name, type, angle, separation, orb: distance }]
  }))
}

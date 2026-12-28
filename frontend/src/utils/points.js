import { signedArc } from './angles'

// Points that astrologers calculate, with nothing in the sky at them. They are off until switched on.
export const HORIZON_POINTS = ['Fortune', 'Spirit', 'Vertex'] // counted from the horizon, so they need the time and place
export const POINTS = ['Lilith', 'Selena', ...HORIZON_POINTS]
export const isPoint = name => POINTS.includes(name)

export const POINT_COLOR = '#9ab0c2' // one quiet colour for all, as they are no bodies
export const POINT_ORB = 3 // degrees, unless another is chosen for conjunctions; their only aspect is the conjunction

/**
 * The switched on points out of `all` from the server. `choice` is { shown, trueLilith }: the server gives
 * Lilith twice, and only one of them is on the wheel, always under the name Lilith. Points counted from
 * the horizon are left out where there is none.
 */
export function shownPoints(all = [], { shown, trueLilith }, hasHorizon) {
  const [mean, osculating] = ['Lilith', 'TrueLilith'].map(name => all.find(point => point.name === name))
  return all.filter(({ name }) => name !== 'TrueLilith').map(point => point.name !== 'Lilith' ? point : {
    ...(trueLilith ? { ...osculating, name: 'Lilith' } : mean), osculating: trueLilith, other: trueLilith ? mean : osculating,
  }).filter(point => shown.includes(point.name) && (hasHorizon || !point.needs_place))
}

/**
 * Conjunctions of the points with planets, nodes and angles, in the form of the server's aspects. The points
 * counted from the horizon are not compared with the angles: the Vertex, for one, is always near the Descendant.
 */
export function pointConjunctions(points, planets, angles, orb) {
  const asBodies = Object.entries(angles || {}).map(([name, longitude]) => ({ name: name.toUpperCase(), longitude }))
  return points.flatMap(point => [...planets, ...(point.needs_place ? [] : asBodies)].flatMap(body => {
    const separation = Math.abs(signedArc(point.longitude - body.longitude))
    return separation > orb ? [] : [{ planet1: point.name, planet2: body.name, type: 'conjunction', angle: 0, separation, orb: separation }]
  }))
}

// Transits: the planets of a chosen moment around a birth chart that stands still.
// Only longitudes that the server has calculated are compared here.

export const TRANSIT_ORBS = [1, 2, 3] // degrees; the person chooses one, the first is the usual
export const CONJUNCTION_ORBS = [3, 5, 10] // wider, because a conjunction matters most
const WIDEST_MINOR_ORB = 1

const ANGLE_OF = {
  conjunction: 0, sextile: 60, square: 90, trine: 120, opposition: 180,
  semisextile: 30, semisquare: 45, quintile: 72, sesquiquadrate: 135, biquintile: 144, quincunx: 150,
}
const MAJOR = ['conjunction', 'sextile', 'square', 'trine', 'opposition']

// As in the birth chart itself, the angles and the South Node take part only in conjunctions.
const CONJUNCTION_ONLY = ['SNode', 'ASC', 'DSC', 'MC', 'IC']
const NODES = ['NNode', 'SNode']

// Birth planets have names of their own on the wheel, where the same planet is there twice.
const NATAL = 'natal:'
export const natalName = name => NATAL + name
export const isNatal = name => name.startsWith(NATAL)
export const plainName = name => isNatal(name) ? name.slice(NATAL.length) : name
export const spokenName = name => isNatal(name) ? `birth ${plainName(name)}` : name

export const minorOrb = orb => Math.min(orb, WIDEST_MINOR_ORB)

const apart = (a, b) => Math.abs(((a - b) % 360 + 540) % 360 - 180)

const orbOf = (type, orb, conjunctionOrb) =>
  type === 'conjunction' ? conjunctionOrb : MAJOR.includes(type) ? orb : minorOrb(orb)

/** Aspects from moving planets (`planet1`) to birth planets and angles (`planet2`), like those of the server. */
export function transitAspects(planets, natalPlanets, angles, orb, conjunctionOrb) {
  const targets = [
    ...natalPlanets.map(({ name, longitude }) => ({ name, key: natalName(name), longitude })),
    ...Object.entries(angles).map(([name, longitude]) => ({ name: name.toUpperCase(), key: name.toUpperCase(), longitude })),
  ]
  return planets.flatMap(planet => targets.flatMap(target => {
    // Aspects between the nodes come in pairs that say the same, so one pair is enough.
    if (NODES.includes(planet.name) && NODES.includes(target.name) && (planet.name !== 'NNode' || target.name !== 'NNode')) return []
    const onlyConjunction = [planet.name, target.name].some(name => CONJUNCTION_ONLY.includes(name))
    const separation = apart(planet.longitude, target.longitude)
    return Object.entries(ANGLE_OF).flatMap(([type, angle]) => {
      if (onlyConjunction && type !== 'conjunction') return []
      // Opposite one node is on the other one, and that conjunction is shown already.
      if (type === 'opposition' && NODES.includes(planet.name) !== NODES.includes(target.name)) return []
      const distance = Math.abs(separation - angle)
      if (distance > orbOf(type, orb, conjunctionOrb)) return []
      return [{ planet1: planet.name, planet2: target.key, type, angle, separation, orb: distance }]
    })
  }))
}

/** The birth house in which a longitude is. */
export function houseOf(longitude, houses) {
  const norm = degrees => (degrees % 360 + 360) % 360
  return houses.find(({ cusp }, i) => norm(longitude - cusp) < norm(houses[(i + 1) % houses.length].cusp - cusp))?.number
}

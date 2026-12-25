/** How far the Moon is ahead of the Sun, 0–360°: 0 new, 90 first quarter, 180 full, 270 last quarter. */
export function moonElongation(planets) {
  const longitudeOf = name => planets.find(planet => planet.name === name)?.longitude
  const sun = longitudeOf('Sun')
  const moon = longitudeOf('Moon')
  if (sun === undefined || moon === undefined) return null
  return (moon - sun + 360) % 360
}

/**
 * Outline of the sunlit part of a disc of the given radius around 0,0, as seen from
 * the northern hemisphere: the right side is lit while the Moon grows, the left while it wanes.
 */
export function litMoonPath(elongation, radius) {
  const waxing = elongation < 180
  const terminator = Math.cos(elongation * Math.PI / 180) // 1 new, 0 half, -1 full
  const limbSweep = waxing ? 1 : 0
  // The edge of the shadow bends towards the lit side in a crescent, away from it later.
  const terminatorSweep = terminator > 0 ? 1 - limbSweep : limbSweep
  const width = (Math.abs(terminator) * radius).toFixed(2)
  return `M0,${-radius} A${radius},${radius} 0 0 ${limbSweep} 0,${radius}`
    + ` A${width},${radius} 0 0 ${terminatorSweep} 0,${-radius}Z`
}

const MAIN_PHASES = ['New moon', 'First quarter', 'Full moon', 'Last quarter']
const PHASES_BETWEEN = ['Waxing crescent', 'Waxing gibbous', 'Waning gibbous', 'Waning crescent']
const MAIN_PHASE_ORB = 6 // degrees, about half a day either side of the exact moment

/** The name of the phase and the lit share of the disc in whole percent. */
export function moonPhase(elongation) {
  const nearest = Math.round(elongation / 90)
  const isMain = Math.abs(elongation - nearest * 90) <= MAIN_PHASE_ORB
  const name = isMain ? MAIN_PHASES[nearest % 4] : PHASES_BETWEEN[Math.floor(elongation / 90)]
  const percent = Math.round((1 - Math.cos(elongation * Math.PI / 180)) * 50)
  // Rounding must not call a crescent unlit, or a gibbous Moon full.
  return { name, percent: isMain ? percent : Math.min(99, Math.max(1, percent)) }
}

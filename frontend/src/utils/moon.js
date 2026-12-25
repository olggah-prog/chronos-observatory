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

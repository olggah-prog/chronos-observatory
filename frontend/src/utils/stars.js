const BRIGHT_MAGNITUDE = 1.5 // the smaller the magnitude, the brighter the star
const CLOSE = 1.8 // degrees: nearer than this, two marks at the same height would touch

export const isBright = star => star.magnitude < BRIGHT_MAGNITUDE

/**
 * Give neighbouring stars different heights (`level` 0, 1 or 2) in the ring, so that marks
 * at almost the same longitude stay apart. The longitudes are not changed.
 */
export function levelStars(stars) {
  const last = [] // longitude of the latest star at each level
  return [...stars].sort((a, b) => a.longitude - b.longitude).map(star => {
    const free = [0, 1, 2].find(level => !(star.longitude - last[level] < CLOSE))
    const level = free ?? last.indexOf(Math.min(...last))
    last[level] = star.longitude
    return { ...star, level }
  })
}

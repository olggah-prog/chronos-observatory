const BRIGHT_MAGNITUDE = 1.5 // the smaller the magnitude, the brighter the star
// The royal stars, in the colours they really have in the sky, made stronger.
const ROYAL_COLORS = {
  Aldebaran: '#ff6b57',
  Antares: '#ff6b57',
  Fomalhaut: '#5cc8ff',
  Regulus: '#5cc8ff',
}
// Degrees: nearer than this, two marks side by side would touch.
const CLOSE = 1.8
const CLOSE_TO_ROYAL = 2.4 // a royal star has a circle around it

export const isBright = star => star.magnitude < BRIGHT_MAGNITUDE
export const royalColor = star => ROYAL_COLORS[star.name]
export const isRoyal = star => star.name in ROYAL_COLORS

const apart = (a, b) => Math.abs(((a.longitude - b.longitude + 540) % 360) - 180)

/**
 * Give neighbouring stars different places (`level` 0, 1 or 2) across the ring, so that dots
 * at almost the same longitude stay apart. The longitudes are not changed. Royal stars
 * choose first, because their circles fit only in the middle of the ring, at level 0.
 */
export function levelStars(stars) {
  const placed = []
  const ordered = [...stars].sort((a, b) => isRoyal(b) - isRoyal(a) || a.longitude - b.longitude)
  for (const star of ordered) {
    const taken = placed
      .filter(other => apart(star, other) < (isRoyal(star) || isRoyal(other) ? CLOSE_TO_ROYAL : CLOSE))
      .map(other => other.level)
    placed.push({ ...star, level: [0, 1, 2].find(level => !taken.includes(level)) ?? 0 })
  }
  return placed
}

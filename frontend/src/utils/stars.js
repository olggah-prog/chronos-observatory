const BRIGHT_MAGNITUDE = 1.5 // the smaller the magnitude, the brighter the star
// The royal stars, in the colours they really have in the sky, made stronger.
const ROYAL_COLORS = {
  Aldebaran: '#ff8a3c',
  Antares: '#ff4f45',
  Fomalhaut: '#f5f7ff',
  Regulus: '#5cc8ff',
}
export const ROYAL_CIRCLE_R = 4.7
const UNITS_PER_DEGREE = 3.2 // along the middle of the star ring
const GAP = 0.8

export const isBright = star => star.magnitude < BRIGHT_MAGNITUDE
export const royalColor = star => ROYAL_COLORS[star.name]
export const isRoyal = star => star.name in ROYAL_COLORS

// The dot grows smoothly with the brightness: about 4 for Sirius, 2.8 for Capella, 1.5 for the faintest.
export const starDotRadius = star => 0.55 + 2.3 * 10 ** (-0.122 * star.magnitude)

const outerRadius = star => isRoyal(star) ? ROYAL_CIRCLE_R : starDotRadius(star)

function wouldTouch(a, b) {
  const apart = Math.abs(((a.longitude - b.longitude + 540) % 360) - 180) * UNITS_PER_DEGREE
  return apart < outerRadius(a) + outerRadius(b) + GAP
}

/**
 * Stars lie along the middle of the ring. Neighbours that would touch are moved to its opposite
 * sides by `offset`, except a royal star: its circle fits only in the middle, so the other
 * star moves further. The longitudes are not changed.
 */
export function placeStars(stars) {
  const sorted = [...stars].sort((a, b) => a.longitude - b.longitude)
  // Start after a gap, so that 0° does not split a pair.
  const start = Math.max(0, sorted.findIndex((star, i) => !wouldTouch(star, sorted.at(i - 1))))
  const ordered = [...sorted.slice(start), ...sorted.slice(0, start)]
  let side = 1
  return ordered.map((star, i) => {
    const previous = i > 0 && wouldTouch(ordered[i - 1], star) ? ordered[i - 1] : null
    const next = i < ordered.length - 1 && wouldTouch(star, ordered[i + 1]) ? ordered[i + 1] : null
    side = previous ? -side : 1
    if (isRoyal(star) || !(previous || next)) return { ...star, offset: 0 }
    const besideRoyal = [previous, next].some(other => other && isRoyal(other))
    return { ...star, offset: side * (besideRoyal ? 6.5 : 4.5) }
  })
}

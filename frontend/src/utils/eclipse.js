// What the server says about an eclipse: { body, type, now, greatest_utc, penumbral_magnitude, cover }.
// `cover` is the disc over the eclipsed one: the Moon over the Sun, or the Earth's shadow over the Moon.

const fixed = value => value.toFixed(2)
const circle = (x, y, r) =>
  `M${fixed(x - r)},${fixed(y)} a${fixed(r)},${fixed(r)} 0 1 1 ${fixed(2 * r)},0 a${fixed(r)},${fixed(r)} 0 1 1 ${fixed(-2 * r)},0Z`

/** Outline of the hidden part of a disc of the given radius around 0,0; empty when nothing is hidden. */
export function coveredPath(cover, radius) {
  if (!cover) return ''
  const [x, y, r] = [cover.x, cover.y, cover.radius].map(value => value * radius)
  const apart = Math.hypot(x, y)
  if (r <= 0 || apart >= radius + r) return ''
  if (apart <= r - radius) return circle(0, 0, radius)
  if (apart <= radius - r) return circle(x, y, r)
  // The two edges cross at the ends of a chord at right angles to the line between the centres.
  const along = (apart * apart + radius * radius - r * r) / (2 * apart)
  const half = Math.sqrt(Math.max(0, radius * radius - along * along))
  const [ux, uy] = [x / apart, y / apart]
  const from = `${fixed(along * ux - half * uy)},${fixed(along * uy + half * ux)}`
  const to = `${fixed(along * ux + half * uy)},${fixed(along * uy - half * ux)}`
  const largeDisc = along < 0 ? 1 : 0
  const largeCover = along > apart ? 1 : 0
  return `M${from} A${fixed(radius)},${fixed(radius)} 0 ${largeDisc} 0 ${to} A${fixed(r)},${fixed(r)} 0 ${largeCover} 0 ${from}Z`
}

/** "Total lunar eclipse". */
export function eclipseName({ body, type }) {
  return `${type[0].toUpperCase()}${type.slice(1)} ${body === 'Sun' ? 'solar' : 'lunar'} eclipse`
}

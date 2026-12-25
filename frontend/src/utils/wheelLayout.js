const POINTER_GAP = 4.2 // degrees: room for a pointer to pass beside a symbol
const SYMBOL_GAP = 6.4 // degrees: room for two symbols side by side

const norm = angle => ((angle % 360) + 360) % 360

/**
 * Spread symbols around a circle so that neighbours are at least `gap` degrees
 * apart, moving each as little as possible and keeping their order.
 *
 * Only the place where a symbol is drawn changes: `longitude` is returned
 * untouched, and the drawing angle is added as `displayAngle`.
 */
function spreadAroundCircle(items, gap) {
  if (items.length < 2) return items.map(item => ({ ...item, displayAngle: norm(item.longitude) }))
  const step = Math.min(gap, 360 / items.length)
  const sorted = [...items].sort((a, b) => norm(a.longitude) - norm(b.longitude))

  // Unroll the circle at its widest empty arc, where no group can straddle the cut.
  let start = 0
  let widest = -1
  sorted.forEach((item, i) => {
    const previous = sorted[(i + sorted.length - 1) % sorted.length]
    const empty = norm(item.longitude - previous.longitude)
    if (empty > widest) {
      widest = empty
      start = i
    }
  })
  const ordered = [...sorted.slice(start), ...sorted.slice(0, start)]
  const origin = ordered[0].longitude

  // Symbols that would touch join a group, centred on its members' true places.
  const groups = []
  ordered.forEach((item, i) => {
    let group = { sum: norm(item.longitude - origin) - i * step, count: 1 }
    while (groups.length && groups.at(-1).sum / groups.at(-1).count > group.sum / group.count) {
      const previous = groups.pop()
      group = { sum: previous.sum + group.sum, count: previous.count + group.count }
    }
    groups.push(group)
  })

  const shifts = groups.flatMap(group => Array(group.count).fill(group.sum / group.count))
  return ordered.map((item, i) => ({ ...item, displayAngle: norm(origin + shifts[i] + i * step) }))
}

/**
 * Place symbols outside the ring without overlaps: crowded neighbours alternate
 * between a near lane (0) and a far lane (1), which keeps sideways shifts small.
 */
export function placeSymbols(items) {
  let lastNear = null
  return spreadAroundCircle(items, POINTER_GAP).map(item => {
    const crowded = lastNear !== null && norm(item.displayAngle - lastNear) < SYMBOL_GAP
    if (!crowded) lastNear = item.displayAngle
    return { ...item, lane: crowded ? 1 : 0 }
  })
}

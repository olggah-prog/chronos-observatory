const POINTER_GAP = 4.2 // degrees: room for a pointer to pass beside a symbol
const SYMBOL_GAP = 6.4 // degrees: room for two symbols side by side

const FIXED_WEIGHT = 1e6 // a fixed symbol keeps its place and its neighbours move aside

const norm = angle => ((angle % 360) + 360) % 360

/**
 * Spread symbols around a circle so that neighbours are at least `gap` degrees
 * apart, moving each as little as possible and keeping their order.
 *
 * Only the place where a symbol is drawn changes: `longitude` is returned
 * untouched, and the drawing angle is added as `displayAngle`. Items marked
 * `fixed` stay at their own longitude.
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

  // Symbols that would touch join a group, centred on its members' true places
  // (or on the fixed one among them).
  const groups = []
  ordered.forEach((item, i) => {
    const weight = item.fixed ? FIXED_WEIGHT : 1
    let group = { sum: (norm(item.longitude - origin) - i * step) * weight, weight, count: 1 }
    while (groups.length && groups.at(-1).sum / groups.at(-1).weight > group.sum / group.weight) {
      const previous = groups.pop()
      group = { sum: previous.sum + group.sum, weight: previous.weight + group.weight, count: previous.count + group.count }
    }
    groups.push(group)
  })

  const shifts = groups.flatMap(group => Array(group.count).fill(group.sum / group.weight))
  return ordered.map((item, i) => ({ ...item, displayAngle: norm(origin + shifts[i] + i * step) }))
}

const INNER_GAP = 7.6 // degrees: smaller symbols, but nearer to the centre

/** Place the birth planets, which stand in one row inside the ring when there are transits around it. */
export const placeInnerSymbols = items => spreadAroundCircle(items, INNER_GAP)

/**
 * The middle of the free arc that is best for a word `width` degrees wide, clear of everything at `taken`.
 * It stays at `last` as long as that is free, so that the word does not jump about while the planets move.
 */
export function placeWord(taken, width, last) {
  const room = turn => Math.min(180, ...taken.map(other => Math.abs(norm(other - turn + 180) - 180)))
  if (last !== null && room(last) >= width / 2) return last
  const turns = Array.from({ length: 180 }, (_, i) => i * 2)
  return turns.reduce((best, turn) => room(turn) > room(best) ? turn : best)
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

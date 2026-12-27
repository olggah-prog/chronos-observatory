// A highlighted item keeps its own colour at full brightness. The slider can make everything that
// bright, so the item is also bolder and has a glow: wide faint copies of its shape under it.
export const GLOW = [[13, 0.05], [10.5, 0.06], [8, 0.08], [6, 0.1], [4, 0.14]].map(([width, opacity]) => ({ width, opacity }))

// Highlighted items are kept as keys. An aspect is known by its kind and its two bodies.
export const bodyKey = name => `body:${name}`
export const signKey = name => `sign:${name}`
export const starKey = name => `star:${name}`
export const mansionKey = (culture, number) => `mansion:${culture}:${number}`
export const seasonKey = name => `season:${name}`
export const aspectKey = ({ type, planet1, planet2 }) => `aspect:${type}:${planet1}:${planet2}`

export const toggle = (keys, key) => keys.includes(key) ? keys.filter(item => item !== key) : [...keys, key]

// Several marks in the same place: each click highlights the next one alone, then all of them, then none.
export function cycle(keys, group) {
  const rest = keys.filter(key => !group.includes(key))
  const lit = group.filter(key => keys.includes(key))
  if (!lit.length) return [...rest, group[0]]
  if (lit.length > 1) return rest
  const next = group.indexOf(lit[0]) + 1
  return next < group.length ? [...rest, group[next]] : [...rest, ...group]
}

export function distanceToLine(p, a, b) {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const length = dx * dx + dy * dy
  const part = length ? Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.y - a.y) * dy) / length)) : 0
  return Math.hypot(p.x - a.x - part * dx, p.y - a.y - part * dy)
}

export function nearestFirst(items, distance) {
  return items.map(item => ({ item, distance: distance(item) })).sort((a, b) => a.distance - b.distance)
}

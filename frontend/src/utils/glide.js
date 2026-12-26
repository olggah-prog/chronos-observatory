// Between two calculated charts everything on the wheel glides from its old place to the new one.
// Only the drawing moves: the figures always belong to a calculated chart.

// The short way round from one longitude to another. A day later the wheel is almost where
// it was, so it does not make the whole turn that the sky has made.
export const arcTo = (from, to) => (((to - from + 180) % 360) + 360) % 360 - 180

// `positions` are { longitude, shift, lane } by key.
export function glideStep(from, to, part) {
  return Object.fromEntries(Object.entries(to).map(([key, end]) => {
    const start = from[key]
    if (!start) return [key, end]
    const between = (a, b) => a + (b - a) * part
    return [key, {
      longitude: start.longitude + arcTo(start.longitude, end.longitude) * part,
      shift: between(start.shift, end.shift),
      lane: between(start.lane, end.lane),
    }]
  }))
}

// The same positions, with some longitudes given by hand.
export function hold(positions, longitudes) {
  const held = Object.entries(longitudes || {}).filter(([key]) => positions[key])
  return { ...positions, ...Object.fromEntries(held.map(([key, longitude]) => [key, { ...positions[key], longitude }])) }
}

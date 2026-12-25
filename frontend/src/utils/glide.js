// Between two calculated charts everything on the wheel glides from its old place to the new one.
// Only the drawing moves: the figures always belong to a calculated chart.

const mod = (value, base) => ((value % base) + base) % base

// The way round from one longitude to another. `expected` is about how many degrees really
// passed: it gives the direction, and whole turns are left out.
export function arcTo(from, to, expected) {
  const short = mod(to - from + 180, 360) - 180
  return (short + 360 * Math.round((expected - short) / 360)) % 360
}

// `positions` are { longitude, speed, shift, lane } by key; `speed` is in degrees a day.
export function glideStep(from, to, days, part) {
  return Object.fromEntries(Object.entries(to).map(([key, end]) => {
    const start = from[key]
    if (!start) return [key, end]
    const between = (a, b) => a + (b - a) * part
    return [key, {
      ...end,
      longitude: start.longitude + arcTo(start.longitude, end.longitude, days * (start.speed + end.speed) / 2) * part,
      shift: between(start.shift, end.shift),
      lane: between(start.lane, end.lane),
    }]
  }))
}

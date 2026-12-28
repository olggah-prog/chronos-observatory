// What each point of the Earth sees of an eclipse, worked out from the places of the Sun and Moon
// that the server gives (see eclipse_earth.py). Lengths are in equatorial radii of the Earth.

const RAD = Math.PI / 180
const SUN_RADIUS = 696000 / 6378.137
const MOON_RADIUS = 0.2725076 // of the equator of the Earth; the same as in astronomy/eclipses.py
const POLAR = 1 - 1 / 298.257 // the Earth is a little flat
// The Sun and Moon are up while their upper edge is seen, lifted a little by the air.
const HORIZON = Math.sin(-0.833 * RAD)

const GRID = 0.5 // degrees between the points of the grid
const COLUMNS = 360 / GRID + 1
const ROWS = 180 / GRID + 1

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const minus = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const along = (a, direction, length) => [a[0] + direction[0] * length, a[1] + direction[1] * length, a[2] + direction[2] * length]
const unit = a => { const length = Math.hypot(...a); return [a[0] / length, a[1] / length, a[2] / length] }
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]

// From the equinox to the Greenwich meridian, which turns with the Earth.
function turned([x, y, z], degrees) {
  const [cos, sin] = [Math.cos(degrees * RAD), Math.sin(degrees * RAD)]
  return [x * cos + y * sin, y * cos - x * sin, z]
}

const turnedSteps = map => map.steps.map(({ sun, moon, sidereal }) => ({ sun: turned(sun, sidereal), moon: turned(moon, sidereal) }))

// The place at `part` (0 to 1) of the eclipse, by a curve through the four nearest steps.
function stepAt(map, part) {
  const last = map.steps.length - 1
  const position = Math.min(1, Math.max(0, part)) * last
  const count = Math.min(4, last + 1)
  const first = Math.min(last + 1 - count, Math.max(0, Math.floor(position) - 1))
  const near = map.steps.slice(first, first + count)
  const weights = near.map((_, i) => near.reduce((product, __, j) => i === j ? product : product * (position - first - j) / (i - j), 1))
  const blend = pick => near.reduce((sum, step, i) => sum + weights[i] * pick(step), 0)
  const sidereal = blend(step => step.sidereal)
  const [sun, moon] = ['sun', 'moon'].map(body => turned([0, 1, 2].map(axis => blend(step => step[body][axis])), sidereal))
  return { sun, moon }
}

function standingAt(latitude, longitude) {
  const [sin, cos] = [Math.sin(latitude * RAD), Math.cos(latitude * RAD)]
  const [east, north] = [Math.sin(longitude * RAD), Math.cos(longitude * RAD)]
  const n = 1 / Math.sqrt(cos * cos + POLAR * POLAR * sin * sin)
  return { up: [cos * north, cos * east, sin], at: [n * cos * north, n * cos * east, n * POLAR * POLAR * sin] }
}

// The part of the Sun's disc that is hidden, when the centres are `apart` and the radii are `sun` and `moon`.
export function hiddenPart(apart, sun, moon) {
  if (apart >= sun + moon) return 0
  if (apart <= Math.abs(sun - moon)) return Math.min(1, (moon / sun) ** 2)
  const a = Math.acos((apart * apart + sun * sun - moon * moon) / (2 * apart * sun))
  const b = Math.acos((apart * apart + moon * moon - sun * sun) / (2 * apart * moon))
  return (sun * sun * (a - Math.sin(2 * a) / 2) + moon * moon * (b - Math.sin(2 * b) / 2)) / (Math.PI * sun * sun)
}

// The most of the Sun that is hidden while it is up at a point, and when. Between two steps the Moon passes
// the Sun in a straight line, so its closest approach is found exactly, also when the Sun rises or sets meanwhile.
// `overlap` is how far the edges of the discs are over each other in radii of the Sun, below zero when they do not touch.
function deepestAt(steps, latitude, longitude) {
  const { up: [ux, uy, uz], at: [ax, ay, az] } = standingAt(latitude, longitude)
  let [least, position, ratio, radius] = [Infinity, 0, 1, 1]
  let [px, py, pz, pHeight] = [0, 0, 0, -1]
  for (let i = 0; i < steps.length; i++) {
    const { sun, moon } = steps[i]
    let [sx, sy, sz] = [sun[0] - ax, sun[1] - ay, sun[2] - az]
    const sunAway = Math.sqrt(sx * sx + sy * sy + sz * sz)
    sx /= sunAway; sy /= sunAway; sz /= sunAway
    const height = sx * ux + sy * uy + sz * uz - HORIZON
    const [mx, my, mz] = [moon[0] - ax, moon[1] - ay, moon[2] - az]
    const moonAway = Math.sqrt(mx * mx + my * my + mz * mz)
    const [x, y, z] = [mx / moonAway - sx, my / moonAway - sy, mz / moonAway - sz]
    if (i && (height > 0 || pHeight > 0)) {
      const crossing = pHeight / (pHeight - height)
      const from = pHeight > 0 ? 0 : crossing
      const to = height > 0 ? 1 : crossing
      const [dx, dy, dz] = [x - px, y - py, z - pz]
      const nearest = -(px * dx + py * dy + pz * dz) / (dx * dx + dy * dy + dz * dz)
      const t = Math.min(to, Math.max(from, nearest))
      const apart = (px + dx * t) ** 2 + (py + dy * t) ** 2 + (pz + dz * t) ** 2
      if (apart < least) {
        least = apart
        position = i - 1 + t
        radius = SUN_RADIUS / sunAway
        ratio = MOON_RADIUS / moonAway / radius
      }
    }
    px = x; py = y; pz = z; pHeight = height
  }
  const apart = Math.sqrt(least) / radius
  return { hidden: hiddenPart(apart, 1, ratio), overlap: Math.max(-1, 1 + ratio - apart), part: position / (steps.length - 1) }
}

// The least and greatest height of the Moon (as a sine) between two places in `steps`.
function moonHeights(steps, latitude, longitude) {
  const { up, at } = standingAt(latitude, longitude)
  let [least, greatest] = [1, -1]
  for (const { moon } of steps) {
    const height = dot(unit(minus(moon, at)), up)
    least = Math.min(least, height)
    greatest = Math.max(greatest, height)
  }
  return { least: least - HORIZON, greatest: greatest - HORIZON }
}

const pause = () => new Promise(resolve => setTimeout(resolve))

/**
 * What is seen from everywhere, on a grid from the south pole up and from 180° west to the east.
 * There are two layers. For the Sun: how much of it is hidden, from 0 to 1, and a value that is above zero wherever
 * any of it is, which gives a smooth edge. For the Moon they are above zero where all of the eclipse is seen and where some of it is. It takes about a second, so it lets the page
 * move in between.
 */
export async function seenFromEarth(map) {
  const steps = turnedSteps(map)
  const layers = Array.from({ length: 2 }, () => new Float32Array(COLUMNS * ROWS))
  // The heights of the Moon change slowly, so every third step will do, and the last one.
  const few = steps.filter((_, i) => i % 3 === 0 || i === steps.length - 1)
  for (let row = 0; row < ROWS; row++) {
    if (row % 6 === 5) await pause()
    for (let column = 0; column < COLUMNS; column++) {
      const [latitude, longitude] = [row * GRID - 90, column * GRID - 180]
      const i = row * COLUMNS + column
      if (map.body === 'Sun') {
        const { hidden, overlap } = deepestAt(steps, latitude, longitude)
        layers[0][i] = hidden
        layers[1][i] = overlap
      } else {
        const { least, greatest } = moonHeights(few, latitude, longitude)
        layers[0][i] = least
        layers[1][i] = greatest
      }
    }
  }
  return layers
}

/** The value of a layer at a point, in degrees. */
export function valueAt(layer, latitude, longitude) {
  const x = Math.min(COLUMNS - 1.0001, Math.max(0, (longitude + 180) / GRID))
  const y = Math.min(ROWS - 1.0001, Math.max(0, (latitude + 90) / GRID))
  const [column, row] = [Math.floor(x), Math.floor(y)]
  const [right, above] = [x - column, y - row]
  const i = row * COLUMNS + column
  return (layer[i] * (1 - right) + layer[i + 1] * right) * (1 - above) + (layer[i + COLUMNS] * (1 - right) + layer[i + COLUMNS + 1] * right) * above
}

/** What is seen from one place: { hidden, instant } of the Sun, or { seen: 'all' | 'part' | 'none' } of the Moon. */
export function seenFrom(map, latitude, longitude) {
  const steps = turnedSteps(map)
  if (map.body === 'Sun') {
    const { hidden, part } = deepestAt(steps, latitude, longitude)
    return { hidden, instant: instantAt(map, part) }
  }
  const { least, greatest } = moonHeights(steps, latitude, longitude)
  return { seen: least > 0 ? 'all' : greatest > 0 ? 'part' : 'none' }
}

const lengthOf = map => Date.parse(map.end_utc) - Date.parse(map.start_utc)

const asPlace = ([x, y, z]) => [Math.atan2(y, x) / RAD, Math.atan2(z, Math.hypot(x, y) * POLAR * POLAR) / RAD]

// Where a line first meets the Earth, as [longitude, latitude]. One that passes by gives the nearest point when
// `nearest` is set, and otherwise null.
function meetEarth(from, direction, nearest) {
  // Stretched along the axis, the Earth is a ball.
  const start = [from[0], from[1], from[2] / POLAR]
  const way = unit([direction[0], direction[1], direction[2] / POLAR])
  const middle = -dot(start, way)
  const passing = along(start, way, middle)
  const inside = 1 - dot(passing, passing)
  if (inside < 0 && !nearest) return null
  const point = inside < 0 ? unit(passing) : along(start, way, middle - Math.sqrt(inside))
  return asPlace([point[0], point[1], point[2] * POLAR])
}

const CORNERS = 24

// The edge of the dark shadow on the Earth, where the eclipse is total or annular. Its rays go by the edges of the Sun
// and Moon and cross at the tip of the shadow; beyond the tip the eclipse is annular.
function darkSpot({ sun, moon }) {
  const axis = minus(moon, sun)
  const direction = unit(axis)
  const tip = along(moon, direction, Math.hypot(...axis) * MOON_RADIUS / (SUN_RADIUS - MOON_RADIUS))
  const side = unit(cross(direction, [0, 0, 1]))
  const other = cross(direction, side)
  const centre = meetEarth(moon, direction, false)
  const edge = Array.from({ length: CORNERS }, (_, i) => {
    const angle = 2 * Math.PI * i / CORNERS
    const from = along(along(moon, side, Math.cos(angle) * MOON_RADIUS), other, Math.sin(angle) * MOON_RADIUS)
    return { from, way: minus(tip, from) }
  })
  if (!centre && !edge.some(({ from, way }) => meetEarth(from, way, false))) return null
  return { centre, edge: edge.map(({ from, way }) => meetEarth(from, way, true)) }
}

/** The dark shadow of a solar eclipse every half a minute, as { centre, edge, part }; empty when it misses the Earth. */
export function darkPath(map) {
  if (map.body !== 'Sun') return []
  const count = Math.round(lengthOf(map) / 30000)
  return Array.from({ length: count + 1 }, (_, i) => i / count)
    .map(part => ({ part, ...darkSpot(stepAt(map, part)) }))
    .filter(spot => spot.edge)
}

/** Where the middle of the shadow, or the Moon overhead, is at the greatest eclipse: [longitude, latitude]. */
export function middleOf(map) {
  const { sun, moon } = stepAt(map, map.greatest_at)
  return map.body === 'Sun' ? meetEarth(moon, minus(moon, sun), true) : asPlace(moon)
}

/** The moment of the eclipse at `part` (0 to 1) of it, and the other way round, kept between 0 and 1. */
export const instantAt = (map, part) => Date.parse(map.start_utc) + part * lengthOf(map)
export const partAt = (map, instant) => Math.min(1, Math.max(0, (instant - Date.parse(map.start_utc)) / lengthOf(map)))

/** The dark shadow at `part` of the eclipse, as in darkPath(), or null when it is not on the Earth. */
export const spotAt = (map, part) => map.body === 'Sun' ? darkSpot(stepAt(map, part)) : null

const smooth = (from, to, value) => {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)))
  return t * t * (3 - 2 * t)
}

/**
 * How the Earth is lit at `part` of the eclipse: a function that says for a direction from its centre how dark it is there,
 * from 0 to 1. The light is that of the Sun, with the Moon's shadow in it, or in a lunar eclipse that of the Moon.
 */
export function darknessAt(map, part) {
  const { sun, moon } = stepAt(map, part)
  if (map.body === 'Moon') {
    const light = unit(moon)
    return (x, y, z) => 1 - smooth(-0.02, 0.05, x * light[0] + y * light[1] + z * light[2])
  }
  const light = unit(sun)
  const sunRadius = SUN_RADIUS / Math.hypot(...sun)
  return (x, y, z) => {
    const height = x * light[0] + y * light[1] + z * light[2]
    const day = smooth(-0.06, 0.16, height)
    if (!day) return 1
    const [mx, my, mz] = [moon[0] - x, moon[1] - y, moon[2] - z]
    const away = Math.sqrt(mx * mx + my * my + mz * mz)
    const apart = Math.sqrt((mx / away - light[0]) ** 2 + (my / away - light[1]) ** 2 + (mz / away - light[2]) ** 2) / sunRadius
    return 1 - day * (1 - hiddenPart(apart, 1, MOON_RADIUS / away / sunRadius))
  }
}

/** The line on which a layer of seenFromEarth() has the value `level`: pieces as pairs of directions from the centre of the Earth. */
export function contour(layer, level) {
  const pieces = []
  const corner = (row, column) => ({ latitude: row * GRID - 90, longitude: column * GRID - 180, value: layer[row * COLUMNS + column] - level })
  for (let row = 0; row < ROWS - 1; row++) {
    for (let column = 0; column < COLUMNS - 1; column++) {
      const i = row * COLUMNS + column
      const above = (layer[i] > level) + (layer[i + 1] > level) + (layer[i + COLUMNS] > level) + (layer[i + COLUMNS + 1] > level)
      if (above === 0 || above === 4) continue
      const corners = [corner(row, column), corner(row, column + 1), corner(row + 1, column + 1), corner(row + 1, column)]
      const crossings = []
      corners.forEach((a, i) => {
        const b = corners[(i + 1) % 4]
        if (a.value > 0 === b.value > 0) return
        const t = a.value / (a.value - b.value)
        crossings.push(standingAt(a.latitude + (b.latitude - a.latitude) * t, a.longitude + (b.longitude - a.longitude) * t).up)
      })
      for (let i = 0; i + 1 < crossings.length; i += 2) pieces.push([crossings[i], crossings[i + 1]])
    }
  }
  return pieces
}

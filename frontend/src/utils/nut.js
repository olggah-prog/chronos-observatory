// The figure of Nut, the sky as a woman who bends over the Earth, and the places in the picture around her.
// Angles are degrees along the sky: 0 on the ground in the east (left), 90 at the top, 180 in the west (right).
// Below the ground the circle goes on, pressed flat, to 360. Lengths are units of the drawing; y grows downwards.

const RAD = Math.PI / 180
export const RING = 116 // the way of the decans
export const SUN_WAY = 135
const FLAT = 0.42
const HOURS = { mouth: 120, womb: 53 } // where the first hour of the night begins, and the last one ends

const point = (at, r) => [-r * Math.cos(at * RAD), -r * Math.sin(at * RAD)]

export function onRing(at, r = RING) {
  const [x, y] = point(at, r)
  return [x, y > 0 ? y * FLAT : y]
}

/** The direction from a place on the ring away from its inside, straight across the line. */
export function outwards(at) {
  const [x, y] = point(at, 1)
  const across = y > 0 ? y / FLAT : y
  const length = Math.hypot(x, across)
  return [x / length, across / length]
}

// Her body follows a rounder kind of rectangle, so that the legs and arms stand upright and the back is flat, as in the tombs.
const SQUARE = 2.7
const onBody = (at, r) => {
  const [x, y] = point(at, r)
  const wide = (Math.abs(x / r) ** SQUARE + Math.abs(y / r) ** SQUARE) ** (-1 / SQUARE)
  return [x * wide, y * wide]
}

// [angle, radius] along the back and along the belly: heel, calf, knee, thigh, hip, waist, breast, shoulder, elbow, wrist.
const BACK = [[2, 169], [6, 167.5], [12, 170], [18, 171.5], [25, 169], [32, 170.5], [40, 174], [47, 177.5], [54, 178], [62, 174.5], [72, 172], [84, 172], [97, 173.5], [110, 175], [121, 175.5], [130, 174], [139, 171.5], [148, 169.5], [156, 169.5], [165, 168], [174, 166.5]]
const BELLY = [[174, 162], [165, 161.5], [156, 162], [148, 162], [139, 161], [131, 158], [124, 154], [118, 152.5], [113.5, 147], [109, 150.5], [100, 155], [88, 157], [76, 157], [65, 155], [55, 153.5], [46, 154], [38, 156.5], [30, 159.5], [24, 161], [17, 160.5], [11, 162], [6, 163.5]]
const HAND = [[165.5, 0], [152, 0], [143, -0.3], [144, -2.4], [154, -4.6]]
const FOOT = [[-158, -9], [-149, -4], [-142, -2.8], [-141, 0], [-155, 0], [-168, 0]]

/** A smooth closed line through points; those whose number is in `corners` stay sharp. */
export function smooth(points, corners = []) {
  const at = i => points[(i + points.length) % points.length]
  const write = values => values.map(value => value.toFixed(2)).join(',')
  // The direction of the line in a point.
  const lean = i => corners.includes(i % points.length) ? [0, 0] : [0, 1].map(axis => (at(i + 1)[axis] - at(i - 1)[axis]) / 6)
  return `M${write(points[0])}` + points.map((from, i) => {
    const [out, into, to] = [lean(i), lean(i + 1), at(i + 1)]
    return `C${write([from[0] + out[0], from[1] + out[1]])} ${write([to[0] - into[0], to[1] - into[1]])} ${write(to)}`
  }).join('') + 'Z'
}

const back = BACK.map(([at, r]) => onBody(at, r))
const belly = BELLY.map(([at, r]) => onBody(at, r))
export const BODY = smooth([...back, ...HAND, ...belly, ...FOOT])
/** The air between her and the ground. */
export const AIR = `M${[[belly[0][0], 0], ...belly, [belly.at(-1)[0], 0]].map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join('L')}Z`

// The head hangs down from the shoulders. In its own measures: from the neck to the crown, and towards the face.
const NECK = onBody(127, 156)
const TILT = 70 * RAD
const HEAD = 1.22 // how much larger it is than its measures
const onHead = place => {
  const [up, front] = place.map(value => value * HEAD)
  return [NECK[0] + up * Math.cos(TILT) - front * Math.sin(TILT), NECK[1] + up * Math.sin(TILT) + front * Math.cos(TILT)]
}
const line = points => 'M' + points.map(p => onHead(p).map(value => value.toFixed(2)).join(',')).join('L')
export const FACE = smooth([[-3, 4], [6, 4.6], [9.4, 7], [10.6, 10.6], [12.6, 11], [14, 10.4], [15.4, 11.7], [16.6, 11.2], [17.6, 11.9], [18.8, 11.4], [20, 14.3], [21.4, 14], [25, 11.2], [30, 10.8], [35, 8], [37.5, 1], [35, -7], [27, -10.5], [16, -9.5], [8, -6], [-3, -6]].map(onHead))
export const HAIR = smooth([[31, 10.6], [27, 7.2], [23.5, 1.5], [17.5, -1.5], [10, -2.5], [2, -4.5], [3, -9.5], [10, -12.5], [22, -14.2], [36, -14.2], [49, -13], [50, 3], [42, 8]].map(onHead), [0, 5, 10, 11])
export const EAR = smooth([[23, 0.5], [22.5, -3], [18.5, -3.4], [16.5, -1], [19, 0.6]].map(onHead))
export const EYE = smooth([[23.4, 10], [24.4, 7.4], [23.3, 4], [22, 7]].map(onHead))
export const BROW = line([[26.6, 10.2], [27, 7.4], [26.2, 3.4]])
export const LIPS = line([[17.1, 11.2], [17, 8.2]])
const MOUTH = onHead([17, 10])

/** The place of the Sun inside her body; `part` of the night goes from 0 to 1. */
export function insideNut(part) {
  const body = onBody(HOURS.mouth + (HOURS.womb - HOURS.mouth) * part, 165.5)
  const swallowed = Math.min(1, part / 0.05)
  return body.map((value, i) => MOUTH[i] + (value - MOUTH[i]) * swallowed)
}

/** The twelve hours of the night in her body: { path, middle }. */
export const NIGHT_HOURS = Array.from({ length: 12 }, (_, i) => {
  const edge = part => HOURS.mouth + (HOURS.womb - HOURS.mouth) * part / 12
  const [from, to] = [edge(i), edge(i + 1)]
  const steps = [0, 0.25, 0.5, 0.75, 1].map(part => from + (to - from) * part)
  const edges = [...steps.map(at => onBody(at, 170.5)), ...steps.reverse().map(at => onBody(at, 159))]
  return { path: `M${edges.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join('L')}Z`, middle: onBody((from + to) / 2, 164.8) }
})

/** The five arms of a star, as the Egyptians wrote it. */
export const starPath = size => Array.from({ length: 5 }, (_, i) => `M0,0L${(size * Math.sin(i * 72 * RAD)).toFixed(2)},${(-size * Math.cos(i * 72 * RAD)).toFixed(2)}`).join('')

/** Angles for words beside the places `at`, in their order, so that no two are nearer than `room`. */
export function spread(places, room) {
  const angles = [...places]
  for (let round = 0; round < 60; round++) {
    let moved = false
    for (let i = 1; i < angles.length; i++) {
      const lack = room - (angles[i] - angles[i - 1])
      if (lack > 0.01) {
        angles[i - 1] -= lack / 2
        angles[i] += lack / 2
        moved = true
      }
    }
    if (!moved) break
  }
  return angles
}

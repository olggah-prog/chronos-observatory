// Sah, the Egyptian constellation of Osiris, on the stars of our Orion and Lepus. The outline is our own drawing.
//
// Which stars belong to him and to the two sceptres (the decan Abut), and the Belt as his crown: K. Locher, New Arguments for the
// Celestial Location of the Decanal Belt and for the Origins of the S3h-Hieroglyph, Sesto Congresso Internazionale di Egittologia,
// Atti II, Turin 1993, 279-284. The figure is that of the coffin lids (no. 4 of Neugebauer and Parker): long hair, the feet towards
// Sopdet and the face turned away from her. The sceptres end at the feet, as there; Locher draws them down to alpha and beta Columbae.
// His beta Eridani, before the face, is left out.

import { smooth } from './nut'

const SCALE = 6.8 // units of the drawing for a degree of the sky
const MIDDLE = [-4.7, 7.4] // degrees, in the measures below
const RAD = Math.PI / 180

/** From degrees west of 5h 36m and south of the equator to the drawing: north is up and east on the left. */
const place = ([west, south]) => [(west - MIDDLE[0]) * SCALE, (south - MIDDLE[1]) * SCALE - 63]
const sky = (ra, dec) => place([(84 - ra) * Math.cos(dec * RAD), -dec])

export const BELT = [sky(85.19, -1.943), sky(84.053, -1.202), sky(83.002, -0.299)]
export const SIRIUS = sky(101.287, -16.716)
export const BETELGEUSE = sky(88.793, 7.407)
export const RIGEL = sky(78.634, -8.202)
const BELLATRIX = sky(81.283, 6.35)
const SAIPH = sky(86.939, -9.67)

const [THETA, IOTA, ETA, SIGMA] = [sky(83.819, -5.39), sky(83.858, -5.91), sky(81.119, -2.397), sky(84.686, -2.6)] // of Orion

/** The other stars: of Orion, and iota, kappa, mu, zeta, alpha, beta, epsilon, gamma, eta and delta Leporis. */
export const SAH_STARS = [
  [78.075, -11.869], [78.308, -12.941], [78.233, -16.206], [86.739, -14.822],
  [83.183, -17.822], [82.061, -20.759], [76.365, -22.371], [86.116, -22.448], [89.101, -14.168], [87.83, -20.879],
].map(([ra, dec]) => sky(ra, dec)).concat([SAIPH, THETA, IOTA, ETA, SIGMA])

const line = points => 'M' + points.map(point => point.map(value => value.toFixed(2)).join(',')).join('L')
const shape = (points, corners) => smooth(points.map(place), corners)
const stroke = points => line(points.map(place))

/** The Orion of today, to compare. */
export const GREEK_ORION = line([BETELGEUSE, BELLATRIX, BELT[2], RIGEL, SAIPH, BELT[0], BETELGEUSE])

// The crown is made of the stars themselves: a band from theta to eta, going down behind the head over iota, and three prongs up to the
// Belt, with their tips bent forward. It has the shape of the hieroglyph for Sah.
const middle = [(THETA[0] + ETA[0]) / 2, (THETA[1] + ETA[1]) / 2]
const bent = ([x, y]) => [x + 3.4, y - 3.8]
export const CROWN = line([[IOTA[0] - 0.6, IOTA[1] + 5], IOTA, THETA, ETA])
  + [[THETA, BELT[0]], [middle, BELT[1]], [ETA, BELT[2]]].map(([foot, tip]) => line([foot, tip, bent(tip)])).join('')

// The band lies on the back of the head. In the measures of the head: forward and down from eta, with the face turned up a little.
const onHead = ([forward, down]) => [2.88 + 0.966 * forward + 0.259 * down, 2.4 - 0.259 * forward + 0.966 * down]
export const HEAD = shape([
  ...[[0, 0.4], [0.85, 0.75], [1.35, 1.6], [2, 2.7], [1.55, 3], [1.7, 3.35], [1.45, 3.6], [1.55, 3.95], [1.2, 4.65], [0.1, 4.75]].map(onHead),
  [4.7, 7.9], [2.2, 7.9], [1.6, 6],
], [0, 10, 11])
export const HAIR = shape([onHead([0, 0.4]), onHead([0.55, 0.6]), [3.6, 3.8], [3.3, 4.9], [3.6, 6.2], [3.4, 8.5], [0.8, 8.5], [0.1, 7.3], [0.25, 6.1], [1.45, 4.55]], [0, 5, 6])
export const EYE = shape([[1.3, 1.9], [0.85, 1.72], [0.15, 2.05], [0.85, 2.2]].map(onHead), [0, 2])
export const TORSO = shape([[2.2, 7.7], [0.4, 7.9], [-0.4, 8.7], [0.8, 10.4], [1.6, 12], [1.8, 13.3], [5.6, 13.3], [5.8, 11.8], [6.3, 10.2], [7.2, 8.6], [6.5, 7.9], [5.1, 7.7]], [0, 5, 6, 11])
export const KILT = shape([[1.8, 13.3], [1.2, 15.3], [0.5, 17.9], [2.2, 17.6], [3.4, 16.6], [4.4, 17.6], [5.9, 17.9], [5.8, 15.4], [5.6, 13.3]], [0, 2, 4, 6, 8])
export const KILT_EDGE = stroke([[2.4, 13.3], [3, 15.2], [3.4, 16.6]])
export const LEGS = [
  shape([[0.7, 17.6], [0.6, 19.6], [0.3, 21.6], [-0.5, 22.4], [-1.6, 22.7], [-1.7, 23], [1.6, 23], [1.6, 22], [2.2, 20], [2.6, 17.4]], [0, 5, 6, 9]),
  shape([[4.2, 17.4], [4.8, 19.6], [5.8, 21.6], [5, 22.4], [3.8, 22.7], [3.7, 23], [7.2, 23], [7.2, 22], [6.6, 19.8], [5.8, 17.6]], [0, 5, 6, 9]),
]
export const ARMS = [
  shape([[-0.4, 8.6], [-1, 10.4], [-1.7, 12.2], [-2.8, 14], [-3.2, 14.9], [-2.7, 15.5], [-1.9, 14.9], [-0.7, 13], [0.3, 11], [0.8, 9.6]], [0, 9]),
  shape([[7.2, 8.5], [8, 10.4], [8.8, 12.1], [10, 14], [10.4, 15], [9.9, 15.5], [9.1, 14.8], [7.8, 12.8], [6.8, 11], [6.2, 9.6]], [0, 9]),
]
/** The two sceptres: one through Saiph and zeta and gamma Leporis, the other through eta and delta Leporis. */
export const SCEPTRES = [
  [[-1.6, 8.6], [-2.05, 8.4], [-2.6, 8.6], [-2.95, 9.2], [-2.65, 14.8], [-1.97, 22.4], [-1.95, 23]],
  [[-7.3, 8.6], [-6.85, 8.4], [-6.3, 8.6], [-5.9, 9.2], [-4.95, 14.17], [-3.58, 20.88], [-3.15, 23]],
].map(stroke).join('')
export const ANKH = shape([[10.1, 15.3], [11, 15.6], [11.1, 16.7], [10.2, 16.4]], [2]) + stroke([[11.1, 16.7], [11.9, 18.1]]) + stroke([[10.4, 17.1], [11.8, 16.3]])

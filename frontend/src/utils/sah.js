// Sah, the Egyptian constellation of Osiris, on the stars of our Orion and Lepus. The outline is our own drawing.
//
// Which stars belong to him and to the two sceptres (the decan Abut), and the Belt as his crown: K. Locher, New Arguments for the
// Celestial Location of the Decanal Belt and for the Origins of the S3h-Hieroglyph, Sesto Congresso Internazionale di Egittologia,
// Atti II, Turin 1993, 279-284. He draws the sceptres down to alpha and beta Columbae; here they end at the feet, as on the coffin lids.
// The legs go west, with the sky, and the face looks back to Sirius, as on the ceilings of the New Kingdom.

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

/** The other stars: sigma, eta, theta and iota Orionis, Saiph, and iota, kappa, mu, zeta, alpha, beta, epsilon, gamma, eta and delta Leporis. */
export const SAH_STARS = [
  [84.686, -2.6], [81.119, -2.397], [83.819, -5.39], [83.858, -5.91], [78.075, -11.869], [78.308, -12.941], [78.233, -16.206],
  [86.739, -14.822], [83.183, -17.822], [82.061, -20.759], [76.365, -22.371], [86.116, -22.448], [89.101, -14.168], [87.83, -20.879],
].map(([ra, dec]) => sky(ra, dec)).concat([SAIPH])

const line = points => 'M' + points.map(point => point.map(value => value.toFixed(2)).join(',')).join('L')
const shape = (points, corners) => smooth(points.map(place), corners)
const stroke = points => line(points.map(place))

/** The Orion of today, to compare. */
export const GREEK_ORION = line([BETELGEUSE, BELLATRIX, BELT[2], RIGEL, SAIPH, BELT[0], BETELGEUSE])

// The white crown leans back, as on the reliefs, and the Belt goes up its front.
export const CROWN = shape([[-1.5, 2.75], [-1.45, 1.75], [-0.6, 0.6], [0.2, -0.9], [0.6, -2.3], [0.55, -3.2], [1.2, -3.9], [1.95, -3.3], [1.9, -2.3], [2.1, -0.9], [2.75, 0.8], [3.05, 2.4], [2.5, 3.9], [1.7, 3.5], [1.1, 2.7]], [0, 12])
export const HEAD = shape([[-1.4, 2.75], [-1.5, 3.4], [-2, 4.1], [-1.55, 4.35], [-1.7, 4.75], [-1.45, 5], [-1.55, 5.45], [-1, 5.8], [0, 5.6], [0.3, 6.4], [0, 7.4], [2.7, 7.4], [2.4, 5.8], [2.5, 3.9], [1.7, 3.5], [1.1, 2.7]], [0, 10, 11, 13])
export const BEARD = shape([[-1.5, 5.5], [-0.95, 5.8], [-1.15, 6.9], [-1.7, 7.8], [-2.1, 7.7], [-1.7, 6.8]], [0, 1])
export const EYE = shape([[-1.25, 3.75], [-0.75, 3.5], [0, 3.75], [-0.7, 3.95]], [0, 2])
export const TORSO = shape([[0.1, 7.2], [-1.4, 7.6], [-1.9, 8.4], [-0.9, 9.6], [-0.2, 11.2], [0.1, 13], [3.7, 13], [4, 11], [4.6, 9.4], [5.4, 8.6], [5, 7.7], [2.6, 7.2]], [0, 5, 6, 11])
export const KILT = shape([[0.1, 13], [-0.3, 15], [-0.6, 17.6], [4.9, 18], [4.4, 15.4], [3.7, 13]], [0, 2, 3, 5])
export const LEGS = [
  shape([[-0.3, 17.7], [0.1, 19.8], [0.2, 21.6], [0, 22.3], [0.1, 23], [3.6, 23], [3.5, 22.7], [2.4, 22.4], [1.7, 21.6], [2.1, 20], [2.4, 17.9]], [0, 4, 5, 10]),
  shape([[2.9, 17.9], [4.3, 19.8], [5.7, 21.6], [5.7, 22.3], [5.8, 23], [9.3, 23], [9.2, 22.7], [8.1, 22.4], [7.3, 21.5], [6, 19.7], [4.8, 18]], [0, 4, 5, 10]),
]
export const ARMS = [
  shape([[-1.9, 8.2], [-2.1, 10.2], [-1.9, 11.9], [-2.3, 13.4], [-3.1, 14.5], [-2.9, 15.3], [-2.2, 15.2], [-1.4, 14], [-0.8, 12], [-0.9, 9.6]], [0, 9]),
  shape([[5.4, 8.4], [6.1, 10.2], [6.2, 12.2], [6, 14.4], [6, 16], [5.5, 16.6], [5, 16], [5.1, 14.2], [5.1, 12.2], [4.6, 9.5]], [0, 9]),
]
/** The two sceptres: one through Saiph and zeta and gamma Leporis, the other through eta and delta Leporis. */
export const SCEPTRES = [
  [[-3.7, 8.5], [-3, 9], [-2.4, 8.5]], [[-3, 9], [-2.65, 14.8], [-1.97, 22.4], [-1.95, 23]],
  [[-6.6, 8.5], [-5.9, 9], [-5.3, 8.5]], [[-5.9, 9], [-4.95, 14.17], [-3.58, 20.88], [-3.15, 23]],
].map(stroke).join('')
export const ANKH = stroke([[5.5, 16.6], [5.5, 19.3]]) + stroke([[4.8, 17.5], [6.2, 17.5]])

const BRIGHT_MAGNITUDE = 1.5 // the smaller the magnitude, the brighter the star
const ROYAL_STARS = ['Aldebaran', 'Regulus', 'Antares', 'Fomalhaut']

// B−V colour index from data/hyg.csv: below 0 for blue stars, about 0.8 for yellow, above 1.5 for red.
// Betelgeuse varies and has 1.50 there; 1.85 is its usual value.
const COLOR_INDEX = {
  Achernar: -0.158,
  Acrab: -0.065,
  Alcyone: -0.086,
  Aldebaran: 1.538,
  Algenib: -0.19,
  Algol: -0.003,
  Algorab: -0.012,
  Alkaid: -0.099,
  Altair: 0.221,
  Antares: 1.865,
  Arcturus: 1.239,
  Betelgeuse: 1.85,
  Canopus: 0.164,
  Capella: 0.795,
  Castor: 0.034,
  Dabih: 0.79,
  Deneb: 0.092,
  'Deneb Algedi': 0.18,
  Denebola: 0.09,
  Fomalhaut: 0.145,
  Hamal: 1.151,
  Markab: -0.002,
  Mirach: 1.576,
  Nunki: -0.134,
  Pollux: 0.991,
  Procyon: 0.432,
  Regulus: -0.087,
  Rigel: -0.03,
  Scheat: 1.655,
  Shaula: -0.231,
  Sirius: 0.009,
  Spica: -0.235,
  Vega: -0.001,
  Vindemiatrix: 0.934,
  Zubenelgenubi: 0.147,
  Zubeneshamali: -0.071,
}

// The colour for a colour index, with the real hues made stronger so that they show in small dots.
const COLOR_SCALE = [
  [-0.24, [72, 168, 255]],
  [-0.087, [92, 200, 255]],
  [0, [172, 222, 255]],
  [0.145, [245, 247, 255]],
  [0.43, [255, 243, 200]],
  [0.8, [255, 218, 104]],
  [1.2, [255, 174, 74]],
  [1.538, [255, 138, 60]],
  [1.865, [255, 79, 69]],
]

export function starColor(star) {
  const index = COLOR_INDEX[star.name] ?? 0.145 // white when the colour is not known
  const above = Math.max(1, COLOR_SCALE.findIndex(([value]) => value >= index))
  const [low, lowColor] = COLOR_SCALE[above - 1]
  const [high, highColor] = COLOR_SCALE[above]
  const part = (index - low) / (high - low)
  return `rgb(${lowColor.map((channel, i) => Math.round(channel + (highColor[i] - channel) * part)).join(',')})`
}

export const ROYAL_CIRCLE_R = 4.7
const UNITS_PER_DEGREE = 3.2 // along the middle of the star ring
const GAP = 0.8

export const isBright = star => star.magnitude < BRIGHT_MAGNITUDE
export const isRoyal = star => ROYAL_STARS.includes(star.name)

// The dot grows smoothly with the brightness: about 4 for Sirius, 2.8 for Capella, 1.5 for the faintest.
export const starDotRadius = star => 0.55 + 2.3 * 10 ** (-0.122 * star.magnitude)

const outerRadius = star => isRoyal(star) ? ROYAL_CIRCLE_R : starDotRadius(star)

function wouldTouch(a, b) {
  const apart = Math.abs(((a.longitude - b.longitude + 540) % 360) - 180) * UNITS_PER_DEGREE
  return apart < outerRadius(a) + outerRadius(b) + GAP
}

/**
 * Stars lie along the middle of the ring. Neighbours that would touch are moved to its opposite
 * sides by `offset`, except a royal star: its circle fits only in the middle, so the other
 * star moves further. The longitudes are not changed.
 */
export function placeStars(stars) {
  const sorted = [...stars].sort((a, b) => a.longitude - b.longitude)
  // Start after a gap, so that 0° does not split a pair.
  const start = Math.max(0, sorted.findIndex((star, i) => !wouldTouch(star, sorted.at(i - 1))))
  const ordered = [...sorted.slice(start), ...sorted.slice(0, start)]
  let side = 1
  return ordered.map((star, i) => {
    const previous = i > 0 && wouldTouch(ordered[i - 1], star) ? ordered[i - 1] : null
    const next = i < ordered.length - 1 && wouldTouch(star, ordered[i + 1]) ? ordered[i + 1] : null
    side = previous ? -side : 1
    if (isRoyal(star) || !(previous || next)) return { ...star, offset: 0 }
    const besideRoyal = [previous, next].some(other => other && isRoyal(other))
    return { ...star, offset: side * (besideRoyal ? 6.5 : 4.5) }
  })
}

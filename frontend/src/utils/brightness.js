// The brightness slider: -1 is black and white, 0 the usual quiet look, 1 the brightest.
// Every planet and kind of aspect has its own bright end, picked by hand in the same hue,
// so that they stay as easy to tell apart as they are in the quiet look.

const PLANETS = {
  Sun: '#ffcb1f',
  Moon: '#e4eeff',
  Mercury: '#8fc6f2',
  Venus: '#ffdca6',
  Mars: '#ff5c3d',
  Jupiter: '#ffa544',
  Saturn: '#e2d84c',
  Uranus: '#2fd2ff',
  Neptune: '#5c8bff',
  Pluto: '#b78aff',
  NNode: '#a6dcff',
  SNode: '#a6dcff',
}

const ASPECTS = {
  conjunction: '#ff2420',
  opposition: '#ff7fa6',
  trine: '#3fbcff',
  square: '#ff9a45',
  sextile: '#45e08c',
  semisextile: '#a4ee62',
  semisquare: '#ffb733',
  quintile: '#ffee45',
  sesquiquadrate: '#ff62c4',
  biquintile: '#45f0e6',
  quincunx: '#a77dff',
  parallel: '#ccd6ff',
  contraparallel: '#ffcdb8',
}

function channels(color) {
  if (color[0] === '#') return [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16)).concat(1)
  const [r, g, b, alpha = 1] = color.match(/[\d.]+/g).map(Number)
  return [r, g, b, alpha]
}

const lightness = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b

// The same colour without the hue. Colours lose contrast with it, so they are made lighter by `lift`.
function gray(color, lift) {
  const [r, g, b, alpha] = channels(color)
  const value = lightness([r, g, b])
  const lifted = value + (255 - value) * lift
  return [lifted, lifted, lifted, alpha]
}

function mix(quiet, bright, amount, lift = 0.35) {
  if (!amount || (amount > 0 && !bright)) return quiet
  const to = amount < 0 ? gray(quiet, lift) : channels(bright)
  amount = Math.abs(amount)
  const [r, g, b, alpha] = channels(quiet).map((value, i) => value + (to[i] - value) * amount)
  return `rgba(${Math.round(r)},${Math.round(g)},${Math.round(b)},${alpha.toFixed(3)})`
}

export const brightPlanet = (name, quiet, amount) => mix(quiet, PLANETS[name], amount)
// Comets: the pale green of their gas.
export const brightComet = amount => mix('#93b8ab', '#6dffc8', amount)
// The letter R of a retrograde planet.
export const brightRetrograde = amount => mix('#e2564f', '#ff3b34', amount)
// The Earth's shadow on the Moon. In black and white it stays darker than the Moon itself.
export const brightEclipse = amount => mix('#c23a2b', '#ff3a22', amount, 0)
export const brightAspect = (type, quiet, amount) => mix(quiet, ASPECTS[type], amount)

// Lines, signs, angles and the background have almost no colour. They lose it on the way to
// black and white, and do not get brighter.
export const neutral = (quiet, amount) => mix(quiet, null, amount, 0)

// The same for whole parts of the page around the wheel. Not for the wheel itself: there
// highlighted items keep their colours.
export const neutralPart = amount => amount < 0 ? { filter: `grayscale(${-amount})` } : undefined

// Stars have strong colours already: at the bright end the hue is stronger still, and white stays white.
export function brightStar(quiet, amount, bright) {
  const rgb = channels(quiet).slice(0, 3)
  const middle = lightness(rgb)
  const strong = rgb.map(value => Math.min(255, Math.max(0, middle + (value - middle) * 1.5)))
  return mix(quiet, bright || `rgb(${strong.join(',')})`, amount)
}

// Lines of wide aspects are fainter. They gain strength too, but stay fainter than exact ones.
export const brightOpacity = (quiet, amount) => quiet + (1 - quiet) * 0.6 * Math.max(0, amount)

// The chosen position from -100 to 100, kept only in this browser. Storage can be turned off.
// The "chronos." prefix stays from the old name, so saved settings are not lost.
const BRIGHTNESS_KEY = 'chronos.brightness'

export function loadBrightness() {
  try {
    const value = Number(localStorage.getItem(BRIGHTNESS_KEY))
    return value >= -100 && value <= 100 ? value : 0
  } catch {
    return 0
  }
}

export function saveBrightness(value) {
  try {
    localStorage.setItem(BRIGHTNESS_KEY, String(value))
  } catch {
    // The slider still works, only for this visit.
  }
}

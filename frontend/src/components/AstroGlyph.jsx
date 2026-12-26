import GLYPHS from '../data/astro_glyphs.json'
import { GLOW } from '../utils/highlight'
import { brightEclipse } from '../utils/brightness'
import { coveredPath } from '../utils/eclipse'
import { litMoonPath } from '../utils/moon'

// Planet, sign and aspect symbols, drawn as outlines so they look the same on every device.
// Outlines: Astronomicon by Roberto Corona, SIL Open Font License 1.1
// (public/licenses/astronomicon-OFL.txt), built by tools/build_glyphs.py.

const MOON_R = 320 // a little smaller than the circle of the Sun symbol
const MOON_LINE = 36

// The Moon as it looks at the moment of the chart: the lit part is solid, and a quieter
// thin circle completes the disc, so that a new moon is still there to be seen.
// In a lunar eclipse the Earth's shadow on it is red, and the penumbra only dims the light.
function MoonShape({ elongation, fill, eclipse, brightness }) {
  if (eclipse) {
    const dimmed = 1 - 0.45 * Math.min(1, eclipse.penumbral_magnitude)
    return (
      <>
        <circle data-eclipse={eclipse.now} r={MOON_R} fill={fill} fillOpacity={dimmed}/>
        <path d={coveredPath(eclipse.cover, MOON_R)} fill={brightEclipse(brightness)}/>
      </>
    )
  }
  return (
    <>
      <circle r={MOON_R - MOON_LINE / 2} fill="none" stroke={fill} strokeWidth={MOON_LINE} strokeOpacity="0.6"/>
      <path d={litMoonPath(elongation, MOON_R)} fill={fill}/>
    </>
  )
}

const SUN_R = 320
const ANNULAR_COVER = 0.74 // the real ring is thinner than a pixel at this size
const CORONA = [[1.36, 0.14], [1.24, 0.22], [1.13, 0.4]] // radius in discs of the Sun, opacity

// The Sun in an eclipse, as it looks where most of it is hidden: with a bite taken out by the black
// Moon, as a bright ring around it, or black with the pale corona.
function EclipsedSun({ eclipse: { now, cover }, fill }) {
  if (now === 'total') {
    return (
      <g data-eclipse={now}>
        {CORONA.map(([r, opacity]) => <circle key={r} r={r * SUN_R} fill="#fff" fillOpacity={opacity}/>)}
        <circle r={SUN_R} fill="#000" stroke="#fff" strokeWidth="28"/>
      </g>
    )
  }
  const shape = now === 'annular' ? { x: 0, y: 0, radius: ANNULAR_COVER } : cover
  return (
    <g data-eclipse={now}>
      <circle r={SUN_R} fill={fill}/>
      <path d={coveredPath(shape, SUN_R)} fill="#000"/>
    </g>
  )
}

function GlyphShape({ name, fill, moonElongation, eclipse, brightness }) {
  if (name === 'Sun' && eclipse?.body === 'Sun') return <EclipsedSun eclipse={eclipse} fill={fill}/>
  if (name === 'Moon' && moonElongation != null) return <MoonShape elongation={moonElongation} fill={fill} eclipse={eclipse?.body === 'Moon' ? eclipse : null} brightness={brightness}/>
  return <path d={GLYPHS[name]} fill={fill}/>
}

/** A symbol inside an SVG drawing, centred on `at`. `size` is the font size. With `moonElongation` the Moon shows its phase,
 *  and with `eclipse` the eclipsed body shows its eclipse, in colours of the given `brightness`.
 *  A `lit` symbol is bolder and glows. */
export function GlyphPath({ name, at, size, fill, moonElongation, eclipse, brightness = 0, lit }) {
  const unit = 1000 / size
  const disc = (name === 'Moon' && moonElongation != null) || (name === 'Sun' && eclipse?.body === 'Sun')
  const outline = { fill: 'none', stroke: fill, strokeLinejoin: 'round' }
  return (
    <g style={{pointerEvents:'none'}} transform={`translate(${at.x} ${at.y}) scale(${size / 1000})`}>
      {lit && GLOW.map(({ width, opacity }) => disc
        ? <circle key={width} data-glow r={MOON_R} {...outline} strokeWidth={width * unit} strokeOpacity={opacity}/>
        : <path key={width} data-glow d={GLYPHS[name]} {...outline} strokeWidth={width * unit} strokeOpacity={opacity}/>)}
      {lit && !disc && <path d={GLYPHS[name]} {...outline} strokeWidth={0.9 * unit}/>}
      <GlyphShape name={name} fill={fill} moonElongation={moonElongation} eclipse={eclipse} brightness={brightness}/>
    </g>
  )
}

/** A symbol in running HTML, in a square box of `size` pixels. The box shows `reach` font units each way from the centre. */
export default function AstroGlyph({ name, size, color, moonElongation, eclipse, brightness = 0, reach = 440 }) {
  return (
    <svg viewBox={`${-reach} ${-reach} ${2 * reach} ${2 * reach}`} width={size} height={size} aria-hidden="true" className="inline-block shrink-0">
      <GlyphShape name={name} fill={color} moonElongation={moonElongation} eclipse={eclipse} brightness={brightness}/>
    </svg>
  )
}

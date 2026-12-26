import GLYPHS from '../data/astro_glyphs.json'
import { GLOW } from '../utils/highlight'
import { litMoonPath } from '../utils/moon'

// Planet, sign and aspect symbols, drawn as outlines so they look the same on every device.
// Outlines: Astronomicon by Roberto Corona, SIL Open Font License 1.1
// (public/licenses/astronomicon-OFL.txt), built by tools/build_glyphs.py.

const MOON_R = 320 // a little smaller than the circle of the Sun symbol
const MOON_LINE = 36

// The Moon as it looks at the moment of the chart: the lit part is solid, and a quieter
// thin circle completes the disc, so that a new moon is still there to be seen.
function MoonShape({ elongation, fill }) {
  return (
    <>
      <circle r={MOON_R - MOON_LINE / 2} fill="none" stroke={fill} strokeWidth={MOON_LINE} strokeOpacity="0.6"/>
      <path d={litMoonPath(elongation, MOON_R)} fill={fill}/>
    </>
  )
}

function GlyphShape({ name, fill, moonElongation }) {
  if (name === 'Moon' && moonElongation != null) return <MoonShape elongation={moonElongation} fill={fill}/>
  return <path d={GLYPHS[name]} fill={fill}/>
}

/** A symbol inside an SVG drawing, centred on `at`. `size` is the font size. With `moonElongation` the Moon shows its phase.
 *  A `lit` symbol is bolder and glows. */
export function GlyphPath({ name, at, size, fill, moonElongation, lit }) {
  const unit = 1000 / size
  const disc = name === 'Moon' && moonElongation != null
  const outline = { fill: 'none', stroke: fill, strokeLinejoin: 'round' }
  return (
    <g style={{pointerEvents:'none'}} transform={`translate(${at.x} ${at.y}) scale(${size / 1000})`}>
      {lit && GLOW.map(({ width, opacity }) => disc
        ? <circle key={width} data-glow r={MOON_R} {...outline} strokeWidth={width * unit} strokeOpacity={opacity}/>
        : <path key={width} data-glow d={GLYPHS[name]} {...outline} strokeWidth={width * unit} strokeOpacity={opacity}/>)}
      {lit && !disc && <path d={GLYPHS[name]} {...outline} strokeWidth={0.9 * unit}/>}
      <GlyphShape name={name} fill={fill} moonElongation={moonElongation}/>
    </g>
  )
}

/** A symbol in running HTML, in a square box of `size` pixels. The box shows `reach` font units each way from the centre. */
export default function AstroGlyph({ name, size, color, moonElongation, reach = 440 }) {
  return (
    <svg viewBox={`${-reach} ${-reach} ${2 * reach} ${2 * reach}`} width={size} height={size} aria-hidden="true" className="inline-block shrink-0">
      <GlyphShape name={name} fill={color} moonElongation={moonElongation}/>
    </svg>
  )
}

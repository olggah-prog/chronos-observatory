import { GLOW } from '../utils/highlight'

// A head and a tail, in the same units as the font outlines of AstroGlyph. The head stands in the
// middle, so that its place is exact, and the tail points to the right until it is turned.
const HEAD_R = 110
const TAIL = 'M120,-62 L430,-150 M150,0 L520,0 M120,62 L430,150'

/** Inside an SVG drawing. `angle` turns the tail, in degrees clockwise from the right. */
export function CometPath({ at, size, fill, angle = 0, lit }) {
  const unit = 1000 / size
  return (
    <g style={{ pointerEvents: 'none' }} transform={`translate(${at.x} ${at.y}) rotate(${angle}) scale(${size / 1000})`}>
      {lit && GLOW.map(({ width, opacity }) => <circle key={width} data-glow r={HEAD_R} fill="none" stroke={fill} strokeWidth={width * unit} strokeOpacity={opacity}/>)}
      <circle r={HEAD_R} fill={fill}/>
      <path d={TAIL} fill="none" stroke={fill} strokeWidth={lit ? 48 : 30} strokeLinecap="round" strokeOpacity="0.8"/>
    </g>
  )
}

/** In running HTML, in a square box of `size` pixels. */
export default function CometGlyph({ size, color }) {
  return (
    <svg viewBox="-180 -350 700 700" width={size} height={size} aria-hidden="true" className="inline-block shrink-0">
      <circle r={HEAD_R} fill={color}/>
      <path d={TAIL} fill="none" stroke={color} strokeWidth="32" strokeLinecap="round" strokeOpacity="0.8"/>
    </svg>
  )
}

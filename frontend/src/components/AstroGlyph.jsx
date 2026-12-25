import GLYPHS from '../data/astro_glyphs.json'

// Planet and sign symbols, drawn as outlines so they look the same on every device.
// Outlines: Astronomicon by Roberto Corona, SIL Open Font License 1.1
// (public/licenses/astronomicon-OFL.txt), built by tools/build_glyphs.py.

/** A symbol inside an SVG drawing, centred on `at`. `size` is the font size. */
export function GlyphPath({ name, at, size, fill }) {
  return <path d={GLYPHS[name]} fill={fill} style={{pointerEvents:'none'}}
    transform={`translate(${at.x} ${at.y}) scale(${size / 1000})`}/>
}

/** A symbol in running HTML, in a square box of `size` pixels. */
export default function AstroGlyph({ name, size, color }) {
  return (
    <svg viewBox="-440 -440 880 880" width={size} height={size} aria-hidden="true" className="inline-block shrink-0">
      <path d={GLYPHS[name]} fill={color}/>
    </svg>
  )
}

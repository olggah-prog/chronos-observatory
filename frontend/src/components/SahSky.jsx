import { starPath } from '../utils/nut'
import { ANKH, ARMS, BELT, BETELGEUSE, CROWN, EYE, GREEK_ORION, HAIR, HEAD, KILT, KILT_EDGE, LEGS, RIGEL, SAH_STARS, SCEPTRES, SIRIUS, TORSO } from '../utils/sah'

const GOLD = '#e0b765'
const SKIN = '#e9d6ac'
const QUIET = '#8fa0b8'
const STAR = '#dbe4f0'

const Star = ({ at: [x, y], size, color = STAR, width = 1 }) => (
  <path d={starPath(size)} transform={`translate(${x},${y})`} stroke={color} strokeWidth={width} strokeLinecap="round" fill="none"/>
)

/** Osiris as the constellation Sah, over the real places of the stars, with the Belt of Orion as his crown. `pixels` as in NutSky.jsx. */
export default function SahSky({ pixels, label }) {
  const size = Math.max(5.6, 11 / pixels)
  const word = { fontSize: size, fill: QUIET }
  return (
    <svg viewBox="-190 -186 380 246" role="img" aria-label={label} className="w-full h-full select-none" style={{ fontFamily: 'inherit' }}>
      <g fill="#0d1520" stroke={SKIN} strokeWidth="0.8" strokeLinejoin="round" strokeLinecap="round">
        <path d={SCEPTRES} fill="none"/>
        {[...LEGS, KILT, TORSO, ...ARMS, HEAD].map(path => <path key={path} d={path}/>)}
        <path d={HAIR} fill="#16202f"/>
        <path d={KILT_EDGE} fill="none"/>
        <path d={EYE} fill={SKIN} strokeWidth="0.4"/>
        <path d={ANKH} fill="none"/>
        <path d={CROWN} fill="none" stroke={GOLD} strokeWidth="2"/>
      </g>
      <path d={GREEK_ORION} fill="none" stroke={QUIET} strokeWidth="0.5" strokeOpacity="0.6" strokeDasharray="1.5 3"/>
      {SAH_STARS.map(at => <Star key={at} at={at} size={2.6} width={0.8}/>)}
      <Star at={RIGEL} size={4.6} width={1.2}/>
      <Star at={BETELGEUSE} size={4} color={QUIET}/>
      {BELT.map(at => <Star key={at} at={at} size={4.4} color="#fff" width={1.3}/>)}
      <Star at={SIRIUS} size={6.4} color={GOLD} width={1.6}/>
      <text x={BELT[2][0] + 16} y={BELT[2][1] - 3} {...word} fill={GOLD}>Orion’s Belt</text>
      <text x={BELT[2][0] + 16} y={BELT[2][1] - 3 + size * 1.2} {...word} fill={GOLD}>his crown</text>
      <text x={RIGEL[0] + 18} y={RIGEL[1] + size * 0.35} {...word}>Rigel</text>
      <text x={BETELGEUSE[0] - 7} y={BETELGEUSE[1] + size * 0.35} textAnchor="end" {...word}>Betelgeuse</text>
      <text x={SIRIUS[0]} y={SIRIUS[1] + 9 + size} textAnchor="middle" {...word} fill={GOLD}>Sopdet</text>
      <text x={SIRIUS[0]} y={SIRIUS[1] + 9 + size * 2.2} textAnchor="middle" {...word}>Sirius</text>
      <g {...word} letterSpacing="0.8">
        <text x="-190" y="56">EAST</text>
        <text x="190" y="56" textAnchor="end">WEST</text>
      </g>
    </svg>
  )
}

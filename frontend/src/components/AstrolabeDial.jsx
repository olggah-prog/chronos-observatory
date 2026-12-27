import { memo, useId } from 'react'
import { CZECH_RING, EQUATOR, HOURS_RING, TWILIGHT, alongHorizon, dayHours, heightCircle, polar, radiusOf, zodiacRing } from '../utils/astrolabe'
import { brightPlanet, neutral } from '../utils/brightness'
import { litMoonPath } from '../utils/moon'
import { PLANET_META, ZODIAC_META } from '../utils/planets'
import { norm } from '../utils/skyYear'
import { GlyphPath } from './AstroGlyph'

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII']
const SKY = { day: '#15395a', twilight: '#4b2a24', night: '#06080d' }
const GOLD = '#d6ac6c'
const PALE = '#f0debe'
const SUN_R = 8.5
const MOON_R = 7
const HAND_END = HOURS_RING.outer + 4
const SERIF = 'Georgia, "Times New Roman", serif'
const STAR = Array.from({ length: 10 }, (_, i) => polar(i * 36, i % 2 ? 2 : 5)).map(({ x, y }) => `${x},${y}`).join(' ')
const RAYS = Array.from({ length: 12 }, (_, i) => [polar(i * 30, SUN_R + 1.6), polar(i * 30, SUN_R + (i % 2 ? 3.6 : 5))])

const Line = ({ from, to, ...rest }) => <line x1={from.x} y1={from.y} x2={to.x} y2={to.y} {...rest}/>
const radial = (angle, inner, outer) => ({ from: polar(angle, inner), to: polar(angle, outer) })

// The part of the dial that a line of the list is about is bright, and the rest steps back.
const strength = (chosen, ...parts) => !chosen || parts.includes(chosen) ? 1 : 0.4

function Figure({ angle, radius, size, children, ...rest }) {
  const at = polar(angle, radius)
  return <text transform={`translate(${at.x} ${at.y}) rotate(${angle})`} textAnchor="middle" dominantBaseline="central" fontSize={size} fontFamily={SERIF} {...rest}>{children}</text>
}

// Everything that stands still while time goes by. `bare` leaves out the smallest words.
const Plate = memo(function Plate({ latitude, obliquity, chosen, bare, brightness }) {
  const id = useId()
  const gold = neutral(GOLD, brightness)
  const [cancer, capricorn] = [radiusOf(obliquity), radiusOf(-obliquity)]
  const { lines, numbers } = dayHours(latitude, obliquity)
  const [horizon, dusk] = [heightCircle(0, latitude), heightCircle(TWILIGHT, latitude)]
  // What is below a height is inside its circle, or outside of it in the southern half of the Earth.
  const below = ({ y, r, inside }) => (inside ? '' : `M-400,-400H400V400H-400Z `) + `M${-r},${y}a${r},${r} 0 1 0 ${2 * r},0a${r},${r} 0 1 0 ${-2 * r},0Z`
  const words = [['ORTUS', -1, 3], ['OCCASUS', 1, 3], ['AURORA', -1, -9], ['CREPUSCULUM', 1, -9]]
    .map(([word, side, away]) => ({ word, path: alongHorizon(latitude, side, away, 70) })).filter(({ path }) => path)
  return (
    <g>
      <clipPath id={id + 'sky'}><circle r={cancer}/></clipPath>
      <clipPath id={id + 'paths'}><path clipRule="evenodd" d={`M${-cancer},0a${cancer},${cancer} 0 1 0 ${2 * cancer},0a${cancer},${cancer} 0 1 0 ${-2 * cancer},0Z M${-capricorn},0a${capricorn},${capricorn} 0 1 0 ${2 * capricorn},0a${capricorn},${capricorn} 0 1 0 ${-2 * capricorn},0Z`}/></clipPath>
      <g clipPath={`url(#${id}sky)`} fillRule="evenodd">
        <circle r={cancer} fill={neutral(SKY.day, brightness)}/>
        <path d={below(horizon)} fill={neutral(SKY.twilight, brightness)}/>
        <path d={below(dusk)} fill={neutral(SKY.night, brightness)}/>
        <circle data-part="horizon" cy={horizon.y} r={horizon.r} fill="none" stroke={gold} strokeWidth={chosen === 'ascendant' ? 1.4 : 0.9}/>
      </g>

      <g fill="none" stroke={gold} strokeWidth="0.5" opacity={0.55 * strength(chosen, 'sign')}>
        <circle r={capricorn}/>
        <circle r={EQUATOR}/>
        <circle r={cancer}/>
      </g>

      <g data-part="day" className="cursor-pointer" opacity={strength(chosen, 'day')} clipPath={`url(#${id}paths)`}>
        {lines.map((line, i) => <polyline key={i} points={line.map(({ x, y }) => `${x},${y}`).join(' ')} fill="none" stroke={gold} strokeWidth={chosen === 'day' ? 1.1 : 0.6} strokeOpacity={chosen === 'day' ? 1 : 0.6}/>)}
        {!bare && numbers.map(({ number, at }) => <text key={number} x={at.x} y={at.y} textAnchor="middle" dominantBaseline="central" fontSize="8" fontFamily={SERIF} fill={neutral(PALE, brightness)} fillOpacity={chosen === 'day' ? 1 : 0.7}>{number}</text>)}
      </g>

      <g opacity={strength(chosen, 'ascendant')} fontSize="6" letterSpacing="1.3" fontFamily={SERIF} fill={neutral(PALE, brightness)} fillOpacity="0.85" style={{ pointerEvents: 'none' }}>
        {!bare && words.map(({ word, path }) => (
          <g key={word}>
            <path id={id + word} d={path} fill="none"/>
            <text textAnchor="middle"><textPath href={`#${id}${word}`} startOffset="50%">{word}</textPath></text>
          </g>
        ))}
      </g>

      <g data-part="sun" className="cursor-pointer" opacity={strength(chosen, 'sun', 'star')}>
        <circle r={(HOURS_RING.inner + HOURS_RING.outer) / 2} fill="none" stroke={neutral('#0b1420', brightness)} strokeWidth={HOURS_RING.outer - HOURS_RING.inner}/>
        <circle r={HOURS_RING.outer} fill="none" stroke={gold} strokeWidth="0.6"/>
        <g stroke={gold}>
          {Array.from({ length: 144 }, (_, i) => <Line key={i} {...radial(i * 2.5, HOURS_RING.outer - (i % 6 ? 2 : 4.5), HOURS_RING.outer)} strokeWidth={i % 6 ? 0.35 : 0.8}/>)}
        </g>
        {Array.from({ length: 24 }, (_, i) => <Figure key={i} angle={(i + 1) * 15 + 180} radius={(HOURS_RING.inner + HOURS_RING.outer) / 2 - 2} size="10" fill={gold}>{ROMAN[i % 12]}</Figure>)}
      </g>
    </g>
  )
})

const ZodiacRing = memo(function ZodiacRing({ obliquity, shift, lit, brightness }) {
  const { outer, inner, signs, degrees } = zodiacRing(obliquity, shift)
  const gold = neutral(GOLD, brightness)
  const disc = ({ x, y, r }) => `M${x - r},${y}a${r},${r} 0 1 0 ${2 * r},0a${r},${r} 0 1 0 ${-2 * r},0Z`
  return (
    <g>
      <path d={disc(outer) + disc(inner)} fillRule="evenodd" fill={neutral('#080d15', brightness)} fillOpacity="0.9" stroke={gold} strokeWidth="0.8"/>
      <g stroke={gold} strokeWidth="0.35" strokeOpacity="0.8">{degrees.map((mark, i) => <Line key={i} {...mark}/>)}</g>
      {signs.map(({ name, edge, middle }) => (
        <g key={name}>
          <Line {...edge} stroke={gold} strokeWidth="0.8"/>
          <g transform={`rotate(${Math.atan2(middle.x, -middle.y) * 180 / Math.PI} ${middle.x} ${middle.y})`}>
            <GlyphPath name={name} at={middle} size={10 * Math.max(0.8, Math.min(1.35, Math.hypot(edge.from.x - edge.to.x, edge.from.y - edge.to.y) / 13))} fill={lit === name ? '#fff' : neutral(PALE, brightness)}/>
          </g>
        </g>
      ))}
    </g>
  )
})

// The symbols keep clear of the Sun, the Moon and each other; the dot is where the planet stands.
function planetsApart({ sun, moon, planets }) {
  const taken = [{ ...sun, room: 18 }, { ...moon, room: 14 }]
  return planets.map(planet => {
    const middle = Math.hypot(planet.x, planet.y)
    const places = [9, -9, 18, -18, 27, -27].map(away => polar(planet.angle, middle + away))
    const at = places.find(place => taken.every(({ x, y, room }) => Math.hypot(place.x - x, place.y - y) > room)) || places[0]
    taken.push({ ...at, room: 10 })
    return { ...planet, at }
  })
}

/**
 * The dial itself. `dial` is what it shows, see readDial(); `shift` is where the first sign of the zodiac begins, from the equinox.
 * `chosen` is the part that is told about: 'sun', 'czech', 'day', 'star', 'ascendant', 'moon' or 'sign'; a click on a part calls `onChoose`.
 * `bare` is for a small picture.
 */
export default function AstrolabeDial({ dial, latitude, obliquity, shift, chosen, withPlanets, bare, brightness, label, onChoose }) {
  const { sun, moon, half, sidereal, rising, elongation } = dial
  const gold = neutral(GOLD, brightness)
  const [sunColor, moonColor] = ['Sun', 'Moon'].map(name => brightPlanet(name, name === 'Sun' ? '#e9bb55' : '#cfd8e2', brightness))
  const signOf = longitude => ZODIAC_META[Math.floor(norm(longitude - shift) / 30) % 12].name
  const lit = chosen === 'sign' ? signOf(sun.longitude) : chosen === 'ascendant' ? signOf(dial.ascendant) : null
  return (
    <svg viewBox="-203 -203 406 406" role="img" aria-label={label} className="w-full h-full select-none"
      onClick={event => onChoose(event.target.closest('[data-part]')?.dataset.part || null)}>
      <Plate latitude={latitude} obliquity={obliquity} chosen={chosen} bare={bare} brightness={brightness}/>

      <g data-part="czech" className="cursor-pointer" opacity={strength(chosen, 'czech')}>
        <circle r={(CZECH_RING.inner + CZECH_RING.outer) / 2} fill="none" stroke={neutral('#05070b', brightness)} strokeWidth={CZECH_RING.outer - CZECH_RING.inner}/>
        <g fill="none" stroke={gold} strokeWidth="0.6"><circle r={CZECH_RING.inner}/><circle r={CZECH_RING.outer}/></g>
        {half !== null && <g transform={`rotate(${half})`}>
          {Array.from({ length: 24 }, (_, i) => (
            <g key={i}>
              <Line {...radial((i + 1) * 15, CZECH_RING.inner, CZECH_RING.inner + 4)} stroke={gold} strokeWidth="0.8"/>
              <Figure angle={(i + 1) * 15} radius={(CZECH_RING.inner + CZECH_RING.outer) / 2 + 2} size="9.5" fill={i === 23 ? '#fff' : gold}>{i + 1}</Figure>
            </g>
          ))}
        </g>}
      </g>

      <g data-part="sign" className="cursor-pointer" opacity={strength(chosen, 'sign', 'ascendant', 'star', 'moon')} transform={`rotate(${sidereal})`}>
        <ZodiacRing obliquity={obliquity} shift={shift} lit={lit} brightness={brightness}/>
      </g>

      <g data-part="star" className="cursor-pointer" opacity={strength(chosen, 'star')} transform={`rotate(${sidereal})`}>
        <Line {...radial(0, EQUATOR, 144)} stroke={gold} strokeWidth={chosen === 'star' ? 1.2 : 0.7}/>
        <polygon points={STAR} transform="translate(0 -148)" fill={neutral('#ffd98a', brightness)}/>
        <circle cy={-148} r="9" fill="transparent"/>
      </g>

      {withPlanets && <g opacity={strength(chosen)}>
        {planetsApart(dial).map(({ name, x, y, at }) => {
          const color = brightPlanet(name, PLANET_META[name].color, Math.max(brightness, 0.45))
          return <g key={name}><title>{name}</title><circle cx={x} cy={y} r="1.5" fill={color}/><GlyphPath name={name} at={at} size={11} fill={color}/></g>
        })}
      </g>}

      <g data-part="moon" className="cursor-pointer" opacity={strength(chosen, 'moon')} transform={`rotate(${moon.angle})`}>
        <Line {...radial(0, 0, HOURS_RING.inner - 2)} stroke={moonColor} strokeWidth={chosen === 'moon' ? 1.1 : 0.6}/>
        <g transform={`translate(0 ${-Math.hypot(moon.x, moon.y)})`}>
          <circle r={MOON_R} fill="#0b0f16" stroke={moonColor} strokeWidth="0.7"/>
          <path d={litMoonPath(elongation, MOON_R)} fill={moonColor}/>
        </g>
      </g>

      <g data-part="sun" className="cursor-pointer" opacity={strength(chosen, 'sun', 'czech', 'day', 'sign', 'moon')} transform={`rotate(${sun.angle})`}>
        <Line {...radial(0, 0, HAND_END - 6)} stroke={sunColor} strokeWidth="1.1"/>
        <path d={`M0,${-HAND_END}l2.6,7h-5.2Z`} fill={sunColor}/>
        <g transform={`translate(0 ${-Math.hypot(sun.x, sun.y)})`}>
          <g stroke={sunColor} strokeWidth="1">{RAYS.map(([from, to], i) => <Line key={i} from={from} to={to}/>)}</g>
          <circle r={SUN_R} fill={sunColor}/>
        </g>
      </g>
      <circle r="3" fill={gold}/>

      {chosen === 'ascendant' && <g style={{ pointerEvents: 'none' }}>
        <circle cx={rising.x} cy={rising.y} r="4" fill="none" stroke="#fff" strokeWidth="1.2"/>
        <text x={rising.x - 7} y={rising.y - 6} textAnchor="end" fontSize="8" fill="#fff" stroke="#03070d" strokeWidth="2.5" paintOrder="stroke">ASC</text>
      </g>}
    </svg>
  )
}

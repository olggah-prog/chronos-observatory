import { memo, useId } from 'react'
import DRAWINGS from '../data/year_animals.json'
import { neutral } from '../utils/brightness'
import { yearName } from '../utils/calendar'
import { ANIMALS, CYCLE, ELEMENTS, friendsOf, nameOfYear, onSpiral, point, rivalOf, yearLine } from '../utils/yearAnimals'
import { GlyphPath } from './AstroGlyph'

// Drawings of the animals: OpenMoji, CC BY-SA 4.0; the dragon: Noto Emoji, SIL Open Font License 1.1. See tools/build_year_animals.py.

const GOLD = '#d8bd86'
const PALE = '#f0debe'
const JUPITER_RING = 27.5
const RING = { inner: 75, outer: 101 }
const FIGURE = 19.5 // the longer side of a drawing
export const CHINESE_FONT = '"Songti TC","Songti SC",STSong,"Noto Serif CJK TC","AR PL UMing TW",serif'

const places = Array.from({ length: CYCLE }, (_, i) => i)
const line = (a, b) => ({ x1: a.x, y1: a.y, x2: b.x, y2: b.y })

export function AnimalFigure({ name, size, color, width }) {
  const { box: [x, y, w, h], lines, shape } = DRAWINGS[name]
  const scale = size / Math.max(w, h)
  return (
    <g transform={`scale(${scale}) translate(${-x - w / 2} ${-y - h / 2})`} style={{ pointerEvents: 'none' }}>
      {shape ? <path d={shape} fill={color}/> : <g fill="none" stroke={color} strokeWidth={width / scale} strokeLinecap="round" strokeLinejoin="round">
        {lines.map((d, i) => <path key={i} d={d}/>)}
      </g>}
    </g>
  )
}

function sector(animal, { inner, outer }) {
  const [from, to] = [animal * 30 - 15, animal * 30 + 15]
  const [a, b, c, d] = [point(from, inner), point(from, outer), point(to, outer), point(to, inner)]
  return `M${a.x},${a.y}L${b.x},${b.y}A${outer},${outer} 0 0 1 ${c.x},${c.y}L${d.x},${d.y}A${inner},${inner} 0 0 0 ${a.x},${a.y}Z`
}

// Words on the rim are read from left to right, so in the lower half they go against the clock.
function rimLine(animal) {
  const isLow = animal < 3 || animal > 9
  const radius = isLow ? 106.2 : 103.6
  const [a, b] = [point(animal * 30 - 14, radius), point(animal * 30 + 14, radius)]
  return isLow ? `M${b.x},${b.y}A${radius},${radius} 0 0 0 ${a.x},${a.y}` : `M${a.x},${a.y}A${radius},${radius} 0 0 1 ${b.x},${b.y}`
}

// All that changes only from year to year. `bare` leaves out the words.
const Plate = memo(function Plate({ first, year, chosen, animal, bare, brightness, onYear, onAnimal }) {
  const id = useId()
  const gold = neutral(GOLD, brightness)
  const pale = neutral(PALE, brightness)
  const now = nameOfYear(year)
  const shown = animal ?? now.animal
  const friends = friendsOf(shown)
  const isLit = i => i === shown || i === now.animal || (chosen === 'friends' && (friends.includes(i) || rivalOf(shown) === i))
  const isYearLit = place => {
    if (animal !== null) return place % 12 === animal
    if (chosen === 'element') return Math.floor(place / 2) === Math.floor(now.place / 2)
    return chosen === 'number' || place === now.place
  }
  const corner = i => point(i * 30, RING.inner)
  return (
    <g>
      <g fill="none" stroke={gold} strokeWidth="0.25">
        <circle r={RING.inner} strokeOpacity="0.5"/>
        <circle r={RING.outer} strokeOpacity="0.7"/>
        <circle r={JUPITER_RING} strokeWidth={chosen === 'jupiter' ? 0.6 : 0.25} strokeOpacity={chosen === 'jupiter' ? 1 : 0.5}/>
        {ANIMALS.map((_, i) => <line key={i} {...line(point(i * 30 + 15, RING.inner), point(i * 30 + 15, RING.outer))} strokeOpacity="0.4"/>)}
        {chosen === 'jupiter' && ANIMALS.map((_, i) => <line key={i} {...line(point(i * 30 + 15, JUPITER_RING - 2), point(i * 30 + 15, JUPITER_RING + 2))}/>)}
      </g>

      {ANIMALS.map(({ name, chinese }, i) => {
        const at = point(i * 30, (RING.inner + RING.outer) / 2)
        const lit = isLit(i)
        return (
          <g key={name} role="button" tabIndex={0} aria-label={name} aria-pressed={animal === i} className="cursor-pointer outline-none [&:focus-visible>path:first-child]:stroke-white"
            onClick={() => onAnimal(i)} onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onAnimal(i) } }}>
            <path d={sector(i, RING)} fill={gold} fillOpacity={i === shown ? 0.13 : lit ? 0.05 : 0}/>
            <g transform={`translate(${at.x} ${at.y})`} opacity={lit ? 1 : 0.62}><AnimalFigure name={name} size={FIGURE} color={i === shown ? pale : gold} width={i === shown ? 0.55 : 0.42}/></g>
            <path id={`${id}rim${i}`} d={rimLine(i)} fill="none"/>
            {!bare && <text fontSize="3.1" letterSpacing="0.5" fill={lit ? pale : gold} fillOpacity={lit ? 1 : 0.75} style={{ pointerEvents: 'none' }}>
              <textPath href={`#${id}rim${i}`} startOffset="50%" textAnchor="middle">{name.toUpperCase()} <tspan fontFamily={CHINESE_FONT} fontSize="3.8">{chinese}</tspan></textPath>
            </text>}
          </g>
        )
      })}

      <g opacity={chosen === 'friends' ? 0.25 : 1}>
        {places.map(place => {
          const { element } = nameOfYear(first + place)
          const lit = isYearLit(place)
          const { x, y, angle } = onSpiral(place + 0.5, 3.4)
          const isLow = Math.cos(angle * Math.PI / 180) > 0.01
          const color = neutral(ELEMENTS[element].color, brightness)
          const label = yearName(first + place)
          return (
            <g key={place} data-year={first + place} className="cursor-pointer" onClick={() => onYear(first + place)}>
              <circle cx={x} cy={y} r="4.5" fill="transparent"/>
              <path d={yearLine(place)} fill="none" stroke={color} strokeWidth={lit ? 0.9 : 0.45} strokeOpacity={lit ? 1 : 0.6}/>
              {!bare && <text transform={`translate(${x} ${y}) rotate(${isLow ? angle : angle - 180})`} textAnchor="middle" dominantBaseline="central" fill={lit ? '#fff' : pale} fillOpacity={lit ? 1 : 0.62}
                className={/[A-Z]/.test(label) ? 'text-[2.9px]' : 'text-[4.9px] sm:text-[3.6px]'}>{label}</text>}
            </g>
          )
        })}
      </g>

      {chosen === 'friends' && <g fill="none" stroke={pale} strokeLinejoin="round" style={{ pointerEvents: 'none' }}>
        <path d={'M' + [shown, ...friends].map(corner).map(({ x, y }) => `${x},${y}`).join('L') + 'Z'} strokeWidth="0.6"/>
        {/* It leaves out the middle, where the signs of the year are. */}
        {[shown, rivalOf(shown)].map(i => <line key={i} {...line(corner(i), point(i * 30, JUPITER_RING + 5))} stroke={neutral(ELEMENTS[1].color, brightness)} strokeWidth="0.6" strokeDasharray="1.6 1.4"/>)}
      </g>}
    </g>
  )
})

/**
 * The dial of the animals of the years. `now` is { year, part }, see yearAt(), `jupiter` is from jupiterAt(). `chosen` is the line of the list that is lit,
 * and `animal` the one that the person has chosen, or null. `bare` is for a small picture without words.
 */
export default function YearAnimalsDial({ first, now, jupiter, chosen, animal, bare, brightness, label, onYear, onAnimal, onChoose }) {
  const gold = neutral(GOLD, brightness)
  const passed = now.year - first + now.part
  const bead = onSpiral(passed)
  const { chinese, element } = nameOfYear(now.year)
  const at = point(jupiter.angle, JUPITER_RING)
  const [tip, left, right] = [point(bead.angle, RING.inner + 0.6), point(bead.angle - 1.7, RING.inner - 3.2), point(bead.angle + 1.7, RING.inner - 3.2)]
  return (
    <svg viewBox="-110 -110 220 220" role="group" aria-label={label} className="absolute inset-0 w-full h-full select-none">
      <Plate first={first} year={now.year} chosen={chosen} animal={animal} bare={bare} brightness={brightness} onYear={onYear} onAnimal={onAnimal}/>
      <g data-part="hand" style={{ pointerEvents: 'none' }} opacity={chosen === 'friends' ? 0.3 : 1}>
        <line {...line(point(bead.angle, JUPITER_RING + 4), point(bead.angle, RING.inner - 3))} stroke={gold} strokeWidth="0.35" strokeOpacity="0.45"/>
        <path d={`M${tip.x},${tip.y}L${left.x},${left.y}L${right.x},${right.y}Z`} fill={gold}/>
        <circle cx={bead.x} cy={bead.y} r="1.5" fill="#fff"/>
      </g>
      <g className="cursor-pointer" onClick={() => onChoose('jupiter')}>
        <title>Jupiter</title>
        <circle cx={at.x} cy={at.y} r="5.2" fill="#0a0807"/>
        <GlyphPath name="Jupiter" at={at} size={chosen === 'jupiter' ? 11 : 9} fill={neutral(PALE, brightness)}/>
      </g>
      <g className="cursor-pointer" onClick={() => onChoose('number')} fontFamily={CHINESE_FONT} fontSize="15.5" textAnchor="middle" fill={neutral(ELEMENTS[element].color, brightness)}>
        <circle r="20" fill="transparent"/>
        <text y="-2.2">{chinese[0]}</text>
        <text y="14">{chinese[1]}</text>
      </g>
    </svg>
  )
}

import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import { PLANET_META, ZODIAC_META } from '../utils/planets'
import { ASPECT_TYPES, DECLINATION_ASPECTS, MAJOR_ASPECTS, MINOR_ASPECTS, aspectColor, isByDeclination } from '../utils/aspects'
import { brightOpacity, brightPlanet, brightRetrograde, neutral, neutralPart } from '../utils/brightness'
import { GLOW, aspectKey, bodyKey, cycle, distanceToLine, nearestFirst, seasonKey, signKey, starKey, toggle } from '../utils/highlight'
import { signedArc } from '../utils/angles'
import { HOUSE_SYSTEMS } from '../utils/houses'
import { MORE_STARS, MORE_STAR_NAMES, POINT_FACTS } from '../data/facts'
import { dayRange } from '../utils/people'
import { cometColor, cometName, isComet, tailSide, whyUnseen } from '../utils/comets'
import { movingAngle } from '../utils/directions'
import { mansionTitle, partAt } from '../utils/mansions'
import { eclipseName } from '../utils/eclipse'
import { moonElongation } from '../utils/moon'
import { POINT_COLOR, isPoint } from '../utils/points'
import { useGlide } from '../hooks/useGlide'
import { useTopOf } from '../hooks/useTopOf'
import { MARK_SIZE, isMarkedRetrograde, placeMarks } from '../utils/retrograde'
import { isEquinox } from '../utils/seasons'
import { placeInnerSymbols, placeSymbols } from '../utils/wheelLayout'
import { ORBS, each } from '../utils/orbs'
import { houseOf, isNatal, natalName, plainName, spokenName } from '../utils/transits'
import { isBright, isCluster, isRoyal, outerRadius, placeStars, starColor } from '../utils/stars'
import AstroGlyph, { GlyphPath } from './AstroGlyph'
import Choice from './Choice'
import CometControls from './CometControls'
import { CometPath } from './CometGlyph'
import Dropdown from './Dropdown'
import PointControls from './PointControls'
import Sheet from './Sheet'
import Switch from './Switch'
import StarDot, { StarSample } from './StarDot'
import { t } from '../i18n'

// The wheel takes the height that the screen has left under `top`, with room for the timeline. On a low screen it would
// become too small, so there the timeline goes below the edge, and the wheel is whole as long as it is not smaller than LEAST_WHEEL.
const TIMELINE_ROOM = 104
const USEFUL_WHEEL = 480
const LEAST_WHEEL = 360
const wheelWidth = top => `min(100%, max(${LEAST_WHEEL}px, min(${USEFUL_WHEEL}px, 100svh - ${top + 4}px), 100svh - ${top + TIMELINE_ROOM}px))`

const CX = 300
const CY = 300
// From the outside in: symbols, zodiac ring, stars, houses, aspects.
const SYMBOL_LANES = [250, 275] // the second one is used only where symbols crowd
const POINTER_BEND_R = 236
const RING_OUTER_R = 216
const RING_INNER_R = 193
const SIGN_R = 203 // a little inside the middle of the ring, clear of the degree marks
const ASPECT_R = 157
const DEGREES_INNER_R = 206 // where the degree marks end when there is no zodiac ring
const SEASON_OUTER_R = 224 // the marks of solstices and equinoxes, clear of the bends of the pointers
const STAR_RING_WIDTH = 21
const MANSION_RING_WIDTH = 17
const MANSION_COLOR = 'rgba(214,223,236,0.6)' // as the signs
const CHAR_SPACE = 3.4 // degrees that a Chinese character needs; a narrower mansion has no room for its name
const HOUSE_WIDTH = 28 // with the stars shown; without them the houses reach ASPECT_R

// With transits the birth planets stand inside the ring, in a row of their own outside the house numbers.
const NATAL_WIDTH = 35
const NATAL_SYMBOL = 21
const NATAL_HOUSE_WIDTH = 19
const NATAL_COLOR = 'rgba(226,232,242,0.82)' // one quiet colour for all, so that they are not taken for the moving ones
const MOVING_ANGLE_COLOR = '#7fb8ad' // apart from the angles of the birth, which have no colour
const TRANSIT_LEAD_OPACITY = 0.75

const LINE = 'rgba(210,220,235,0.34)'
const DEGREE_LINE = 'rgba(210,220,235,0.5)'
// Marks and names of the angles are half transparent, to leave the planets in front.
const AXIS_LINE = 'rgba(225,230,238,0.4)'
const AXIS_NAME = 'rgba(225,230,238,0.5)'
const AXIS_THROUGH_LINE = 'rgba(225,230,238,0.38)' // quiet enough to leave the aspects in front
const isQuiet = name => name === 'NNode' || name === 'SNode' || isPoint(name) // the nodes and calculated points stay as quiet as the angles, for the same reason
const QUIET_OPACITY = 0.5
const UNSEEN_OPACITY = 0.4 // of comets
const SEASON_COLOR = 'rgba(225,230,238,0.65)'
const DAY_ARC_WIDTH = 5
const DAY_ARC_OPACITY = 0.4
const HOUSE_LINE = 'rgba(190,203,222,0.3)'

// `turn` is counted in degrees from the left end of the horizon, counterclockwise,
// the way longitudes grow. The horizon itself is the horizontal diameter.
function point(turn, radius) {
  const angle = (180 - turn) * Math.PI / 180
  return {
    x: CX + radius * Math.cos(angle),
    y: CY + radius * Math.sin(angle),
  }
}

const symbolRadius = lane => SYMBOL_LANES[0] + lane * (SYMBOL_LANES[1] - SYMBOL_LANES[0])

// The opposite of point().
function turnAt({ x, y }) {
  return 180 - Math.atan2(y - CY, x - CX) * 180 / Math.PI
}

// How far from a mark, in pixels on the screen, a click or a tap still counts.
// With a finger, two stars about equally near cannot be told apart.
const MOUSE = { reach: 12, unclear: 1.5 }
const FINGER = { reach: 22, unclear: 6 }

// A planet is pulled by its symbol. A press that moves less than `slack` pixels is a click.
const MOUSE_GRAB = { reach: 13, slack: 4 }
const FINGER_GRAB = { reach: 20, slack: 7 }
const NO_ANGLE_R = 40 // this near the centre the direction of the pointer means nothing
const MAX_TURN = 1080 // the most the server moves a planet at once

function midAngle(a, b) {
  return a + (((b - a) % 360 + 360) % 360) / 2
}

const CONJUNCTION_WIDTH = 5

const ANGLES = ['ASC', 'DSC', 'MC', 'IC']

const MINOR_DASH = '2 3' // tells minor aspects from major ones, whatever the colour

const DEGREES = Array.from({ length: 360 }, (_, deg) => deg)

// Longer marks at 5, 10 and 30 degrees make single degrees easy to count.
function degreeMarkLength(deg) {
  if (deg % 30 === 0) return 9
  if (deg % 10 === 0) return 6
  return deg % 5 === 0 ? 4.5 : 2.5
}

// Leaves the ring exactly at the true longitude, then bends to the symbol if it was moved.
function pointerPoints(trueTurn, symbolTurn, lane) {
  return [
    point(trueTurn, RING_OUTER_R),
    point(trueTurn, RING_OUTER_R + 6),
    point(symbolTurn, POINTER_BEND_R),
    point(symbolTurn, symbolRadius(lane) - 14),
  ]
}

const toPoints = corners => corners.map(({ x, y }) => `${x},${y}`).join(' ')

// The shared planet colours are muted; thin glyphs on a dark ground need more contrast.
function lighten(hex) {
  const channels = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16))
  return `rgb(${channels.map(value => Math.round(value + (255 - value) * 0.3)).join(',')})`
}

function planetColor(name, brightness) {
  return brightPlanet(name, lighten(isPoint(name) ? POINT_COLOR : PLANET_META[name]?.color || (movingAngle(name) ? MOVING_ANGLE_COLOR : '#cbd5e1')), brightness)
}

// When its place has to change because another symbol comes near, the letter slides there.
function RetrogradeMark({ at, offset, color }) {
  return (
    <g data-retrograde transform={`translate(${at.x} ${at.y})`} style={{ pointerEvents: 'none' }}>
      <text textAnchor="middle" dominantBaseline="central" fontSize={MARK_SIZE} fill={color}
        style={{ transform: `translate(${offset.x}px, ${offset.y}px)`, transition: 'transform 250ms' }}>R</text>
    </g>
  )
}

// Wide faint copies of a line, to be drawn under it.
function Glow({ as: Shape, color, ...shape }) {
  return GLOW.map(({ width, opacity }) => (
    <Shape key={width} data-glow {...shape} fill="none" stroke={color} strokeWidth={width} strokeOpacity={opacity} strokeLinecap="round" strokeLinejoin="round"/>
  ))
}

function RadialLine({ turn, from, to, ...line }) {
  const a = point(turn, from)
  const b = point(turn, to)
  return <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} {...line}/>
}

// Drawn once for 0° Aries on the left and then turned as a whole, because there are so many.
const degreeMarks = degrees => degrees.map(deg => (
  <RadialLine key={deg} data-degree={deg} turn={deg} from={RING_OUTER_R} to={RING_OUTER_R - degreeMarkLength(deg)} strokeWidth="0.7"/>
))
const DEGREE_MARKS = degreeMarks(DEGREES)
const DEGREE_MARKS_BETWEEN_SIGNS = degreeMarks(DEGREES.filter(deg => deg % 30)) // the ring already draws sign boundaries

const VIEWS = [
  { value: 'local', label: 'Local', hint: 'The sky from the chosen city, with the Ascendant and houses' },
  { value: 'world', label: 'World', hint: 'The same moment without a place: no Ascendant, Midheaven or houses' },
]

const VIEWS_WITHOUT_TIME = VIEWS.map(option => option.value === 'local' ? { ...option, disabled: true, hint: 'Needs the time of birth, which is not known' } : option)

const ZODIACS = [
  { value: 'sidereal', label: 'Sidereal', hint: 'Signs measured from the stars (Fagan / Bradley)' },
  { value: 'tropical', label: 'Tropical', hint: 'Signs measured from the spring equinox' },
]

function AspectSample({ type, brightness }) {
  if (isByDeclination(type)) {
    return (
      <svg viewBox="0 0 16 8" aria-hidden="true" className="w-4 h-2 shrink-0" fill="none" stroke={aspectColor(type, brightness)}>
        <path d={`M0,2.5 H16 M0,5.5 H16${type === 'contraparallel' ? ' M6.5,8 L9.5,0' : ''}`} strokeWidth="1.2"/>
      </svg>
    )
  }
  return (
    <svg viewBox="0 0 16 4" aria-hidden="true" className="w-4 h-1 shrink-0">
      <line x1="0" y1="2" x2="16" y2="2" stroke={aspectColor(type, brightness)} strokeWidth={type === 'conjunction' ? 4 : 2}
        strokeDasharray={MINOR_ASPECTS.includes(type) ? MINOR_DASH : undefined}/>
    </svg>
  )
}

// A conjunction has no room for a line across the wheel, so it is a bold arc between
// the two exact degrees, along the inside of the ring. Closer than about a degree it is widened enough to be seen.
function conjunctionArc(first, second, radius, least = 0.6) {
  const apart = signedArc(second - first)
  return { middle: first + apart / 2, half: Math.max(Math.abs(apart) / 2, least), r: radius - CONJUNCTION_WIDTH / 2 }
}

// A transit is measured against the degree marks: the arc has its true length, or one degree if it is shorter.
const TRANSIT_ARC_HALF = 0.5

function ConjunctionArc({ arc: { middle, half, r }, color, lit }) {
  const from = point(middle - half, r)
  const to = point(middle + half, r)
  const d = `M${from.x},${from.y} A${r},${r} 0 0 0 ${to.x},${to.y}`
  return (
    <>
      {lit && <Glow as="path" d={d} color={color}/>}
      <path data-aspect="conjunction" d={d} fill="none" stroke={color} strokeWidth={CONJUNCTION_WIDTH + (lit ? 1.5 : 0)}/>
    </>
  )
}

// A parallel is drawn like its symbol, as two thin lines side by side; a contraparallel has a stroke across them.
// Bodies near each other on the wheel, as the Sun and Mercury often are, leave no room for a line. They get
// an arc between their degrees, clear of the circle, which is widened enough to be seen when they are very close.
const PAIR_GAP = 1.4 // from the middle to each line
const PAIR_STROKE = 4.5
const PAIR_ARC_WITHIN = 15 // degrees
const PAIR_ARC_HALF = 1.5
const PAIR_ARC_INSET = 9

function pairArc(first, second, radius) {
  const arc = conjunctionArc(first, second, radius, PAIR_ARC_HALF)
  return { ...arc, r: radius - PAIR_ARC_INSET }
}

function PairLine({ type, arc, from, to, color, opacity, lit }) {
  let path
  let stroke // across the middle, a little slanted
  if (arc) {
    const { middle, half, r } = arc
    path = away => {
      const [a, b] = [middle - half, middle + half].map(turn => point(turn, r + away))
      return `M${a.x},${a.y} A${r + away},${r + away} 0 0 0 ${b.x},${b.y}`
    }
    stroke = [point(middle - 0.6, r - PAIR_STROKE), point(middle + 0.6, r + PAIR_STROKE)]
  } else {
    const length = Math.hypot(to.x - from.x, to.y - from.y) || 1
    const [ux, uy] = [(to.x - from.x) / length, (to.y - from.y) / length]
    path = away => `M${from.x - uy * away},${from.y + ux * away} L${to.x - uy * away},${to.y + ux * away}`
    const [x, y] = [(from.x + to.x) / 2, (from.y + to.y) / 2]
    stroke = [-1, 1].map(side => ({ x: x + side * (ux * 1.6 - uy * PAIR_STROKE), y: y + side * (uy * 1.6 + ux * PAIR_STROKE) }))
  }
  return (
    <g data-aspect={type}>
      {lit && <Glow as="path" d={path(0)} color={color}/>}
      <g fill="none" stroke={color} strokeWidth={lit ? 1.5 : 0.7} opacity={opacity}>
        <path d={path(-PAIR_GAP)}/>
        <path d={path(PAIR_GAP)}/>
        {type === 'contraparallel' && <polyline points={toPoints(stroke)} strokeWidth={lit ? 1.6 : 1}/>}
      </g>
    </g>
  )
}

// Where the Moon can be on a day whose hour is not known.
function DayArc({ moon, turn, radius, color }) {
  const [from, to] = [turn - dayRange(moon), turn + dayRange(moon)].map(end => point(end, radius))
  return <path data-day-arc d={`M${from.x},${from.y} A${radius},${radius} 0 0 0 ${to.x},${to.y}`} fill="none" stroke={color} strokeWidth={DAY_ARC_WIDTH} strokeOpacity={DAY_ARC_OPACITY} strokeLinecap="round"/>
}

function distanceToAspect(p, { arc, from, to }) {
  if (!arc) return distanceToLine(p, from, to)
  const aside = Math.min(arc.half, Math.max(-arc.half, signedArc(turnAt(p) - arc.middle)))
  const nearest = point(arc.middle + aside, arc.r)
  return Math.hypot(p.x - nearest.x, p.y - nearest.y)
}

// A click on the word opens the choice of where the signs are measured from, and the switches for the ring, the decans and the solstices.
function ZodiacControls({ shown, onShownChange, decansShown, onDecansShownChange, seasonsShown, onSeasonsShownChange, zodiac, onZodiacChange }) {
  return (
    <Dropdown below id="zodiac-panel" text="Zodiac" buttonLabel="Zodiac" panelLabel="Zodiac" panelClass="w-max">
      <div className="flex"><Choice name="Zodiac type" options={ZODIACS} value={zodiac} onChange={onZodiacChange}/></div>
      <div className="mt-2 pt-1 border-t border-white/10">
        <Switch on={shown} onChange={onShownChange}>Show ring</Switch>
        <Switch on={decansShown} onChange={onDecansShownChange}>Egyptian decans</Switch>
        <Switch on={seasonsShown} onChange={onSeasonsShownChange}>Solstices, equinoxes</Switch>
      </div>
    </Dropdown>
  )
}

const NAKSHATRAS = [
  { value: false, label: 'Equal', hint: '27 equal parts, as in the Vedanga Jyotisha, the oldest Indian book on astronomy' },
  { value: true, label: 'Unequal', hint: 'Parts of 6°40′, 13°20′ and 20°, as in the system of Garga' },
]

function MansionControls({ choice, onChange }) {
  return (
    <Dropdown below id="mansion-panel" text="Lunar mansions" buttonLabel="Lunar mansions" panelLabel="Lunar mansions" panelClass="w-max">
      <Switch on={choice.chinese} onChange={chinese => onChange({ ...choice, chinese })}>China, 28 xiu</Switch>
      <Switch on={choice.indian} onChange={indian => onChange({ ...choice, indian })}>India, 27 nakshatras</Switch>
      {choice.indian && <div className="flex ps-9 py-1"><Choice name="Length of the nakshatras" options={NAKSHATRAS} value={choice.unequal} onChange={unequal => onChange({ ...choice, unequal })}/></div>}
    </Dropdown>
  )
}

// Choosing a house system also shows the houses, as nothing else on the wheel would change.
function HouseControls({ shown, onShownChange, system, systemShown, onSystemChange }) {
  return (
    <Dropdown below id="house-panel" text="Houses" buttonLabel="Houses" panelLabel="Houses" panelClass="w-52">
      <Switch on={shown} onChange={onShownChange}>Show houses</Switch>
      <div role="group" aria-label="House system" className="mt-2 pt-1 border-t border-white/10">
        {HOUSE_SYSTEMS.map(({ value, label }) => (
          <button key={value} type="button" aria-pressed={value === system} onClick={() => { onSystemChange(value); onShownChange(true) }}
            className={'flex items-center gap-2 w-full py-1.5 text-[11px] tracking-[0.12em] uppercase ' + (value === system ? 'text-slate-100' : 'text-slate-400 hover:text-slate-200')}>
            <span aria-hidden="true" className={'w-2 h-2 rounded-full border ' + (value === system ? 'bg-slate-100 border-slate-100' : 'border-slate-500/60')}/>
            {label}
          </button>
        ))}
      </div>
      {system !== 'W' && systemShown === 'W' && <p className="mt-1 text-[10px] text-slate-400">This system does not work near the poles, so Whole Sign is used.</p>}
    </Dropdown>
  )
}

// Sets the orb of a few aspects at once, or of one. While they differ, there is a dash.
function OrbSelect({ label, types, orbs, onChange }) {
  const same = types.every(type => orbs[type] === orbs[types[0]])
  return (
    <select aria-label={label} title={label} value={same ? orbs[types[0]] : ''} onChange={event => onChange({ ...orbs, ...each(types, Number(event.target.value)) })}
      className="w-[3.4rem] max-sm:w-[4.6rem] shrink-0 rounded border border-white/20 bg-[#0b1726] px-1.5 py-0.5 text-[11px] text-slate-100 hover:border-white/50">
      {!same && <option value="" disabled>—</option>}
      {ORBS.map(orb => <option key={orb} value={orb}>{orb}°</option>)}
    </select>
  )
}

// A drop-down panel with one switch for all aspects, and under it a switch and an orb for each kind.
function AspectControls({ aspects, brightness, orbs, usualOrbs, onOrbsChange, shown, onToggleAll, onToggleType }) {
  const isUsual = ASPECT_TYPES.every(type => orbs[type] === usualOrbs[type])
  const row = type => (
    <div key={type} className="flex items-center gap-3">
      <Switch on={shown.includes(type)} onChange={() => onToggleType(type)}>{type}</Switch>
      <span className="ms-auto text-[10px] text-slate-500">{aspects.filter(aspect => aspect.type === type).length}</span>
      <AspectSample type={type} brightness={brightness}/>
      <OrbSelect label={t`Orb: ${t(type)}`} types={[type]} orbs={orbs} onChange={onOrbsChange}/>
    </div>
  )
  const group = (name, types) => (
    <div className="mt-1.5 pt-1.5 border-t border-white/10">
      <div className="flex items-center justify-between py-0.5 text-[9px] tracking-[0.2em] text-slate-400 uppercase">
        {name}
        <span className="flex items-center gap-2">Orb for all <OrbSelect label={t`Orb for all: ${t(name)}`} types={types} orbs={orbs} onChange={onOrbsChange}/></span>
      </div>
      {types.map(row)}
    </div>
  )
  return (
    <Dropdown id="aspect-panel" text="Aspects" buttonLabel="Choose aspects and orbs" panelLabel="Aspects shown on the wheel, and their orbs" panelClass="w-[19.5rem] max-w-[calc(100vw-3.5rem)]">
      <div className="flex items-center justify-between">
        <Switch on={shown.length > 0} onChange={onToggleAll}>Show aspects</Switch>
        <button type="button" aria-pressed={isUsual} onClick={() => onOrbsChange(usualOrbs)} title="Each aspect gets its usual orb back"
          className={'px-2.5 py-1 rounded-full border text-[11px] tracking-[0.08em] uppercase transition-colors ' + (isUsual ? 'border-slate-300/60 bg-slate-300/30 text-slate-100' : 'border-slate-500/60 text-slate-300 hover:text-slate-100')}>Usual orbs</button>
      </div>
      {group('Major', MAJOR_ASPECTS)}
      {group('Minor', MINOR_ASPECTS)}
      {group('By declination', DECLINATION_ASPECTS)}
    </Dropdown>
  )
}

// A switch for every planet and node and, when there is a place, for every angle.
// With transits the birth planets have switches of their own.
function PlanetControls({ planets, eclipse, natal, pair, moving, brightness, angles, hidden, onChange }) {
  const row = (name, glyph) => (
    <Switch key={name} on={!hidden.includes(name)}
      onChange={on => onChange(on ? hidden.filter(item => item !== name) : [...hidden, name])}>
      {glyph}{plainName(name)}
    </Switch>
  )
  return (
    <Dropdown id="planet-panel" text="Planets" buttonLabel="Choose planets" panelLabel="Planets and angles shown on the wheel" panelClass="w-72">
      {natal && <div className="pt-1 pb-1 text-[9px] tracking-[0.2em] text-slate-500 uppercase">{pair ? pair.outer : moving.label}, outside</div>}
      <div className="grid grid-cols-2 gap-x-2">
        {planets.map(({ name }) => row(name, movingAngle(name) ? null : <AstroGlyph name={name} size={16} color={planetColor(name, brightness)} moonElongation={moonElongation(planets)} eclipse={eclipse} brightness={brightness}/>))}
      </div>
      {natal && <>
        <div className="mt-2 pt-2 pb-1 border-t border-white/10 text-[9px] tracking-[0.2em] text-slate-500 uppercase">{pair ? pair.inner : 'Birth chart'}, inside</div>
        <div className="grid grid-cols-2 gap-x-2">
          {natal.planets.map(({ name }) => row(natalName(name), <AstroGlyph name={name} size={16} color={neutral(NATAL_COLOR, brightness)} moonElongation={moonElongation(natal.planets)}/>))}
        </div>
      </>}
      {angles && (
        <div className="grid grid-cols-2 gap-x-2 mt-2 pt-2 border-t border-white/10">
          {ANGLES.map(name => row(name))}
        </div>
      )}
      <button type="button" disabled={!hidden.length} onClick={() => onChange([])}
        className="mt-2 pt-2 pb-1 w-full border-t border-white/10 text-start text-[10px] text-slate-300 underline underline-offset-2 hover:text-slate-100 disabled:text-slate-600 disabled:no-underline">
        Show all
      </button>
    </Dropdown>
  )
}

function StarMark({ star, turn, middle, active, brightness }) {
  const at = point(turn, middle + star.offset)
  return (
    <g data-star={star.name}>
      <title>{star.name}</title>
      <circle cx={at.x} cy={at.y} r="5" fill="transparent"/>
      {active && GLOW.map(({ width, opacity }) => (
        <circle key={width} data-glow cx={at.x} cy={at.y} r={outerRadius(star) + width / 2} fill={starColor(star, 1)} fillOpacity={opacity}/>
      ))}
      <StarDot star={star} x={at.x} y={at.y} active={active} brightness={brightness}/>
    </g>
  )
}

// A small triangle whose tip touches the circle at the point: filled for a solstice, an outline for
// an equinox. It takes the Sun's colour on the day when the Sun gets there.
function SeasonMark({ season, turn, lit, brightness }) {
  const corners = toPoints([point(turn, RING_OUTER_R + 1), point(turn - 1.1, SEASON_OUTER_R), point(turn + 1.1, SEASON_OUTER_R)])
  const color = season.today ? planetColor('Sun', lit ? 1 : brightness) : lit ? '#fff' : neutral(SEASON_COLOR, brightness)
  return (
    <g data-season={season.name}>
      <title>{season.name}</title>
      {lit && <Glow as="polygon" points={corners} color={color}/>}
      <polygon points={corners} fill={isEquinox(season) ? 'none' : color} stroke={color} strokeWidth="1" strokeLinejoin="round"/>
    </g>
  )
}

// One division of the sky into lunar mansions or decans, as a ring. A highlighted one is white, with a dot at its star, if it has one.
function MansionRing({ ring, outer, turnOf, isLit, line, brightness, phone }) {
  const inner = outer - MANSION_RING_WIDTH
  const middle = (outer + inner) / 2
  const isChinese = ring.culture === 'chinese'
  return (
    <g data-mansions={ring.culture}>
      <circle cx={CX} cy={CY} r={inner} fill="none" stroke={line} strokeWidth="1"/>
      {ring.parts.map(part => <RadialLine key={part.key} turn={turnOf(part.longitude)} from={outer} to={inner} stroke={line} strokeWidth="1"/>)}
      {ring.parts.map(part => {
        const lit = isLit(part.key)
        const at = point(turnOf(part.longitude + part.span / 2), middle)
        const star = part.starAt !== undefined && point(turnOf(part.starAt), inner)
        const ends = [part.longitude, part.longitude + part.span]
        return (
          <g key={part.key} data-mansion={part.number}>
            <title>{mansionTitle(part)}</title>
            {lit && ends.map((end, i) => <RadialLine key={i} turn={turnOf(end)} from={outer} to={inner} stroke="#fff" strokeWidth="1.4"/>)}
            {(!isChinese || part.span >= CHAR_SPACE) && <text lang={isChinese ? 'zh-Hant' : undefined} x={at.x} y={at.y} textAnchor="middle" dominantBaseline="central" fontSize={isChinese ? (phone ? 12 : 10) : phone ? 11 : 7.5} fontWeight={lit ? 700 : undefined}
              fill={lit ? '#fff' : neutral(MANSION_COLOR, brightness)}>{isChinese ? part.chinese : part.short}</text>}
            {star && lit && <circle data-mansion-star cx={star.x} cy={star.y} r="2.2" fill="#fff"/>}
          </g>
        )
      })}
    </g>
  )
}

const isMore = ({ name }) => MORE_STAR_NAMES.includes(name)

// A drop-down panel with one switch for the whole star ring, and under it a switch for each star: on one page
// the usual stars, and on the other those that are off until they are chosen, by constellation.
function StarControls({ stars, brightness, hidden, onChange, onToggleAll }) {
  const [page, setPage] = useState('usual')
  const isShown = ({ name }) => !hidden.includes(name)
  const usual = stars.filter(star => !isMore(star))
  const more = stars.filter(isMore)
  const isUsual = usual.every(isShown) && !more.some(isShown)
  const put = (list, on) => onChange([...hidden.filter(name => !list.some(star => star.name === name)), ...(on ? [] : list.map(({ name }) => name))])
  const group = (title, list) => (
    <div className="mt-2 border-t border-white/10 first:mt-0 first:border-t-0">
      <div className="pt-1 pb-1 text-[9px] tracking-[0.2em] text-slate-500 uppercase">{title}</div>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-3">
        {list.map(star => (
          <Switch key={star.name} on={isShown(star)} onChange={on => put([star], on)}>
            <StarSample star={star} brightness={brightness}/>
            <span className="text-start tracking-[0.04em] normal-case">{star.name}</span>
          </Switch>
        ))}
      </div>
    </div>
  )
  const pages = [
    { key: 'usual', text: 'Usual', list: usual },
    { key: 'more', text: 'By constellation', list: more },
  ].filter(({ list }) => list.length)
  return (
    <Dropdown id="star-panel" text="Stars" buttonLabel="Choose stars" panelLabel="Stars shown on the wheel" panelClass="w-80 max-w-full sm:w-[30rem]">
      <Switch on={stars.some(isShown)} onChange={onToggleAll}>Show stars</Switch>
      <div className="mt-1 mb-2 flex gap-2">
        {pages.map(({ key, text, list }) => (
          <button key={key} type="button" aria-pressed={page === key} onClick={() => setPage(key)}
            className={'px-2.5 py-1 rounded-full border text-[11px] tracking-[0.04em] transition-colors ' + (page === key ? 'border-slate-300/60 bg-slate-300/30 text-slate-100' : 'border-slate-500/60 text-slate-300 hover:text-slate-100')}>
            {text} <span className="text-[10px] text-slate-400">{list.filter(isShown).length}/{list.length}</span>
          </button>
        ))}
      </div>
      <div key={page} className="pt-1 border-t border-white/10 max-h-[60vh] overflow-y-auto">
        {page === 'usual' ? <>
          {group('Royal', usual.filter(isRoyal))}
          {group('Brightest', usual.filter(star => isBright(star) && !isRoyal(star)))}
          {group('Fainter', usual.filter(star => !isBright(star) && !isCluster(star)))}
          {usual.some(isCluster) && group('Star clusters', usual.filter(isCluster))}
        </> : <>
          <div className="pb-1 text-[10px] text-slate-400">Other named stars of the zodiac constellations and Ophiuchus</div>
          {MORE_STARS.map(({ constellation, names }) => {
            const list = more.filter(({ name }) => names.includes(name))
            return <Fragment key={constellation}>{group(
              <Switch on={list.some(isShown)} onChange={on => put(list, on)}>{constellation}</Switch>, list)}</Fragment>
          })}
        </>}
      </div>
      <button type="button" disabled={isUsual} onClick={() => onChange(MORE_STAR_NAMES)}
        className="mt-2 pt-2 pb-1 w-full border-t border-white/10 text-start text-[10px] text-slate-300 underline underline-offset-2 hover:text-slate-100 disabled:text-slate-600 disabled:no-underline">
        Back to the usual stars
      </button>
    </Dropdown>
  )
}

/**
 * A planet can be pulled around the wheel by its symbol: `onPull(name, turn, last)` is called with the
 * degrees it has been moved by, `last` when it is let go. Until its chart has come, `pulled` holds
 * { name, longitude }, where it is drawn. `pulled.still`, if any, is the chart that the wheel and
 * houses keep standing by meanwhile; the houses and angles are then not shown, as they are not true.
 * `natal`, if any, is the birth chart that stands still while `data` are the transits around it: the houses and
 * angles are then those of the birth chart, and `aspects` go from the moving planets to the birth ones.
 * In a synastry `pair` has the names of both people, { inner, outer }: `natal` is the chart of the first one, and `data`
 * that of the second one instead of transits. Without `onPull` the planets cannot be pulled.
 * With `dayOnly` the hour of birth is not known: the Moon of that chart gets an arc for the whole day.
 * `outerDayOnly` says the same of the second person of a synastry.
 * `comets` are those to be drawn; `cometChoice` says which ones, see shownComets(); `cometPassages` is for the dates in their menu, see CometControls. They stand among the planets,
 * but take no part in aspects and cannot be pulled.
 * `points` are the calculated points to be drawn, and `natalPoints` those of the birth chart, which take their place
 * with transits; `pointChoice` says which ones, see shownPoints(). They cannot be pulled either.
 * `mansionRings` are the rings of lunar mansions and decans to be drawn, see shownMansions(), and `mansionChoice` says which ones.
 * `onSelect(key)` is called with the item to tell about beside the wheel.
 * `corner` stands at the top right of the wheel, at the end of the row of menus if there is room, and `startCorner` in the free corner at the top left.
 * `moving` is what goes around the birth chart, one of MOVING; `canPull(name)` says which of the planets can be pulled.
 * `skyNote` is the line under the wheel when there is an eclipse, solstice or equinox and nothing is highlighted,
 * and `skyAction` a button beside it.
 * On a `phone` it fills the height that it is given, and `onTell()` shows more about what is highlighted. There the menus are in a sheet, which `menusOpen` opens, with `menusEnd` as its last row; `corner` stands in the free corner of the wheel, and what is highlighted
 * is told above the timeline.
 */
export default function CosmogramWheel({ data, natal, pair, dayOnly, outerDayOnly, orbs, usualOrbs, onOrbsChange, corner, startCorner, moving, canPull, motion, wheel, pulled, onPull, timeline, skyNote, skyAction, seasons, stars, starContacts, hiddenStars, onHiddenStarsChange, mansionRings, mansionChoice, onMansionChoiceChange, comets, cometChoice, onCometChoiceChange, cometPassages, points, natalPoints, pointChoice, onPointChoiceChange, aspects, shownAspects, onShownAspectsChange, hidden, onHiddenChange, onSelect, selectedPlanet, highlighted, onHighlightedChange, brightness, view, onViewChange, zodiac, onZodiacChange, houseSystem, houseSystemShown, onHouseSystemChange, phone, menusOpen, onMenusClose, menusEnd, onTell }) {
  const lastShownAspects = useRef(shownAspects)
  const lastHiddenStars = useRef(MORE_STAR_NAMES)
  const svg = useRef(null)
  const place = useRef(null) // of the wheel, whose top does not depend on its size
  const top = useTopOf(place)
  const pull = useRef(null) // the planet under the pressed pointer, and how far it has been moved
  const wasPulled = useRef(false)
  const [housesOn, setHousesOn] = useState(false)
  const [showZodiac, setShowZodiac] = useState(true)
  const [showSeasons, setShowSeasons] = useState(true)
  const line = neutral(LINE, brightness)
  // The Ascendant, Midheaven and houses exist only for a particular place.
  const frame = natal || pulled?.still || data
  const angles = view === 'local' ? frame.angles : null
  const showAngles = Boolean(angles) && !pulled?.still
  const showHouses = housesOn && Boolean(angles)

  function toggleAspectType(type) {
    const next = ASPECT_TYPES.filter(item => shownAspects.includes(item) !== (item === type))
    // With the last one gone, the common switch should bring the usual ones back.
    lastShownAspects.current = next.length ? next : MAJOR_ASPECTS
    onShownAspectsChange(next)
  }

  function changeHiddenStars(next) {
    // With the last star gone, the common switch should bring the usual ones back.
    lastHiddenStars.current = stars.some(({ name }) => !next.includes(name)) ? next : MORE_STAR_NAMES
    onHiddenStarsChange(next)
  }

  // Planets and axis labels share the space outside the ring, so they are spread
  // together. Only the symbols move; every line is drawn at the true longitude.
  const symbols = useMemo(() => {
    const labels = showAngles ? [
      { label: 'ASC', longitude: angles.asc, fixed: true },
      { label: 'MC', longitude: angles.mc },
      { label: 'DSC', longitude: angles.dsc, fixed: true },
      { label: 'IC', longitude: angles.ic },
    ] : []
    const tails = comets.map(comet => ({ name: cometName(comet.id), title: comet.name, longitude: comet.longitude, zodiac_sign: comet.zodiac_sign, tail: tailSide(comet, data.planets[0]), unseen: whyUnseen(comet) }))
    const calculated = points.filter(point => showAngles || !point.needs_place).map(point => ({ ...point, title: POINT_FACTS[point.name].title }))
    return placeSymbols([...data.planets.filter(({ name }) => showAngles || !movingAngle(name)), ...calculated, ...labels, ...tails].filter(item => !hidden.includes(item.label || item.name)))
  }, [data.planets, angles, showAngles, hidden, comets, points])

  const natalSymbols = useMemo(
    () => natal ? placeInnerSymbols([...natal.planets.filter(({ name }) => !hidden.includes(natalName(name))), ...natalPoints]) : [],
    [natal, hidden, natalPoints]
  )

  const houses = frame.houses || []

  // Where things are in the calculated chart, and where they are drawn on the way to it.
  const target = useMemo(() => {
    const still = { shift: 0, lane: 0 }
    return Object.fromEntries([
      ...data.planets.map(p => [bodyKey(p.name), { ...still, longitude: p.longitude }]),
      ...Object.entries(frame.angles).map(([name, longitude]) => [bodyKey(name.toUpperCase()), { ...still, longitude }]),
      ...symbols.map(item => [bodyKey(item.label || item.name), {
        longitude: item.longitude,
        shift: signedArc(item.displayAngle - item.longitude),
        lane: item.lane,
      }]),
      ...houses.map(house => [`house:${house.number}`, { ...still, longitude: house.cusp }]),
      ...stars.map(star => [starKey(star.name), { ...still, longitude: star.longitude }]),
      ...(data.season_points || []).map(season => [seasonKey(season.name), { ...still, longitude: season.longitude }]),
    ])
  }, [data, frame, symbols])
  // The nodes are always opposite each other, so they move together.
  const held = pulled && {
    [bodyKey(pulled.name)]: pulled.longitude,
    ...(pulled.name === 'NNode' && { [bodyKey('SNode')]: pulled.longitude + 180 }),
    ...(pulled.name === 'SNode' && { [bodyKey('NNode')]: pulled.longitude + 180 }),
  }
  const positions = useGlide(target, Date.parse(data.timestamp_utc), motion, wheel, held)
  const drawn = key => positions[key] || target[key]

  // The ring turns so that the Ascendant is always the left end of the horizon.
  // Without a place, 0° Aries is there.
  const leftLongitude = angles ? drawn(bodyKey('ASC')).longitude : 0
  const turnOf = longitude => longitude - leftLongitude
  const longitudeOf = name => isNatal(name) ? natal && [...natal.planets, ...natalPoints].find(planet => planet.name === plainName(name))?.longitude
    : showAngles || !ANGLES.includes(name) ? drawn(bodyKey(name))?.longitude : undefined
  const cuspOf = house => drawn(`house:${house.number}`).longitude
  // Without the zodiac ring only its outer circle with the degrees stays, and the houses reach it.
  const shownStars = useMemo(() => placeStars(stars.filter(star => !hiddenStars.includes(star.name))), [stars, hiddenStars])
  const mansionOuter = showZodiac ? RING_INNER_R : DEGREES_INNER_R
  const starOuter = mansionOuter - mansionRings.length * MANSION_RING_WIDTH
  const innerRadius = mansionRings.length ? starOuter : showZodiac ? RING_INNER_R : RING_OUTER_R
  // The star ring takes its place from the houses and aspects, and gives it back when it is off.
  const contentRadius = shownStars.length ? starOuter - STAR_RING_WIDTH : innerRadius
  const natalInner = contentRadius - NATAL_WIDTH
  const houseInner = natal ? natalInner - NATAL_HOUSE_WIDTH : shownStars.length || mansionRings.length ? Math.min(ASPECT_R, contentRadius - HOUSE_WIDTH) : ASPECT_R
  // Without houses, aspects take over their space.
  const aspectRadius = showHouses ? houseInner : natal ? natalInner : contentRadius
  const starMiddle = (starOuter + contentRadius) / 2

  const isLit = key => highlighted.includes(key)

  const drawnAspects = aspects.flatMap(aspect => {
    if (!shownAspects.includes(aspect.type)) return []
    const first = longitudeOf(aspect.planet1)
    const second = longitudeOf(aspect.planet2)
    if (first === undefined || second === undefined) return []
    const key = aspectKey(aspect)
    if (aspect.type === 'conjunction') {
      // On the way between two charts a fast body can be far from its conjunction; there is none then.
      if (Math.abs(signedArc(second - first)) > orbs.conjunction + 1) return []
      return [{ key, aspect, arc: conjunctionArc(turnOf(first), turnOf(second), contentRadius, natal ? TRANSIT_ARC_HALF : undefined) }]
    }
    if (isByDeclination(aspect.type) && Math.abs(signedArc(second - first)) < PAIR_ARC_WITHIN) {
      return [{ key, aspect, arc: pairArc(turnOf(first), turnOf(second), aspectRadius) }]
    }
    return [{ key, aspect, from: point(turnOf(first), aspectRadius), to: point(turnOf(second), aspectRadius) }]
  })

  const drawnSymbols = symbols.map(item => {
    const name = item.label || item.name
    const { longitude, shift, lane } = drawn(bodyKey(name))
    return {
      ...item,
      name,
      turn: turnOf(longitude),
      at: point(turnOf(longitude + shift), symbolRadius(lane)),
      pointer: pointerPoints(turnOf(longitude), turnOf(longitude + shift), lane),
    }
  })
  const drawnNatal = natalSymbols.map(item => {
    const [turn, symbolTurn] = [turnOf(item.longitude), turnOf(item.displayAngle)]
    return {
      ...item,
      key: bodyKey(natalName(item.name)),
      at: point(symbolTurn, natalInner + 12.5),
      pointer: [point(turn, contentRadius), point(turn, contentRadius - 4), point(symbolTurn, natalInner + 24)],
    }
  })
  // A moving planet stands outside, so a dotted line leads from its place on the ring to where its aspects begin.
  const leading = natal ? drawnSymbols.filter(({ name }) => drawnAspects.some(({ aspect, arc }) => (!arc || isByDeclination(aspect.type)) && aspect.planet1 === name)) : []
  const retrogradeMarks = placeMarks(drawnSymbols)
  const shownSeasons = showSeasons ? seasons : []
  const seasonTurn = season => turnOf(drawn(seasonKey(season.name)).longitude)
  const starTurn = star => turnOf(drawn(starKey(star.name)).longitude)

  const uncertainMoon = dayOnly && !hidden.includes(natal ? natalName('Moon') : 'Moon') && frame.planets.find(({ name }) => name === 'Moon')
  const uncertainOuterMoon = outerDayOnly && !hidden.includes('Moon') && data.planets.find(({ name }) => name === 'Moon')
  // A place that can be anywhere on the arc is not given to a hundredth of a degree.
  const placeText = (item, isBirth) => (isBirth === Boolean(natal) ? dayOnly : !isBirth && outerDayOnly) && (item.name === 'Moon' || item.osculating) ? t`about ${item.longitude.toFixed(0)}° ± ${dayRange(item).toFixed(0)}°` : `${item.longitude.toFixed(2)}°`

  function distanceToSymbol(p, { at, pointer }) {
    return Math.min(Math.hypot(p.x - at.x, p.y - at.y), ...pointer.slice(1).map((corner, i) => distanceToLine(p, pointer[i], corner)))
  }

  function pointOf(event) {
    const matrix = svg.current.getScreenCTM()
    return { p: new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse()), matrix }
  }

  // Lines and stars are too thin to be hit exactly, so a click takes the nearest mark
  // of the ring it falls into. Gives one key, several for marks that cannot be told apart, or none.
  function keysAt(event) {
    const { p, matrix } = pointOf(event)
    const pointer = window.matchMedia('(pointer: coarse)').matches ? FINGER : MOUSE
    const reach = pointer.reach / matrix.a
    const radius = Math.hypot(p.x - CX, p.y - CY)

    if (radius > RING_OUTER_R) {
      const [season] = nearestFirst(shownSeasons, item => {
        const at = point(seasonTurn(item), (RING_OUTER_R + SEASON_OUTER_R) / 2)
        return Math.hypot(p.x - at.x, p.y - at.y)
      })
      const [nearest] = nearestFirst(drawnSymbols, item => distanceToSymbol(p, item))
      if (season?.distance <= Math.min(reach, nearest?.distance ?? Infinity)) return [seasonKey(season.item.name)]
      return nearest?.distance <= Math.max(reach, 15) ? [bodyKey(nearest.item.name)] : []
    }
    if (showZodiac && radius > RING_INNER_R) {
      const longitude = ((turnAt(p) + leftLongitude) % 360 + 360) % 360
      return [signKey(ZODIAC_META[Math.floor(longitude / 30) % 12].name)]
    }
    const ring = radius <= mansionOuter && mansionRings[Math.floor((mansionOuter - radius) / MANSION_RING_WIDTH)]
    if (ring) return [partAt(ring, turnAt(p) + leftLongitude).key]
    if (shownStars.length && radius > contentRadius + 2) {
      const [nearest, second] = nearestFirst(shownStars, star => {
        const at = point(starTurn(star), starMiddle + star.offset)
        return Math.hypot(p.x - at.x, p.y - at.y)
      })
      if (nearest.distance > Math.max(reach, 15)) return []
      const unclear = second && (second.distance - nearest.distance) * matrix.a < pointer.unclear
      return (unclear ? [nearest, second] : [nearest]).map(({ item }) => starKey(item.name))
    }
    if (natal && radius > natalInner) {
      const [nearest] = nearestFirst(drawnNatal, item => distanceToSymbol(p, item))
      if (nearest?.distance <= Math.max(reach, 11)) return [nearest.item.key]
    }
    const near = nearestFirst(drawnAspects, item => distanceToAspect(p, item))
    if (!near.length || near[0].distance > reach) return []
    // Arcs of a group of conjunctions lie on top of each other, and a long one can be fully covered.
    // So does a parallel with another aspect of the same two bodies.
    const samePair = ({ aspect }) => aspect.planet1 === near[0].item.aspect.planet1 && aspect.planet2 === near[0].item.aspect.planet2
    const covered = near.slice(1).filter(({ item, distance }) => Boolean(near[0].item.arc) === Boolean(item.arc) && (item.arc || samePair(item)) && distance - near[0].distance < 0.5)
    return [near[0], ...covered].map(({ item }) => item.key)
  }

  // The planet whose symbol is under the pointer.
  function planetAt(event) {
    const { p, matrix } = pointOf(event)
    const { reach } = event.pointerType === 'touch' ? FINGER_GRAB : MOUSE_GRAB
    const [nearest] = nearestFirst(drawnSymbols.filter(item => !item.label && !isComet(item.name) && !isPoint(item.name) && canPull(item.name)), ({ at }) => Math.hypot(p.x - at.x, p.y - at.y))
    return nearest?.distance * matrix.a <= Math.max(reach, 13 * matrix.a) ? nearest.item.name : null
  }

  function press(event) {
    wasPulled.current = false
    if (!onPull || event.button || !event.isPrimary || pull.current) return
    const name = planetAt(event)
    if (!name) return
    pull.current = { name, id: event.pointerId, x: event.clientX, y: event.clientY, direction: turnAt(pointOf(event).p), turn: 0, moving: false }
  }

  function movePointer(event) {
    const now = pull.current
    if (!now) return showCursor(event)
    if (event.pointerId !== now.id) return
    if (!now.moving) {
      const { slack } = event.pointerType === 'touch' ? FINGER_GRAB : MOUSE_GRAB
      if (Math.hypot(event.clientX - now.x, event.clientY - now.y) < slack) return
      now.moving = true
      wasPulled.current = true
      svg.current.setPointerCapture(event.pointerId)
      svg.current.style.cursor = 'grabbing'
      onSelect(bodyKey(now.name))
    }
    const { p } = pointOf(event)
    if (Math.hypot(p.x - CX, p.y - CY) < NO_ANGLE_R) return
    const direction = turnAt(p)
    now.turn = Math.min(MAX_TURN, Math.max(-MAX_TURN, now.turn + signedArc(direction - now.direction)))
    now.direction = direction
    onPull(now.name, now.turn, false)
  }

  function letGo(event) {
    const now = pull.current
    if (!now || event.pointerId !== now.id) return
    // A finger is captured by the symbol first, and loses it when the wheel takes over.
    if (event.type === 'lostpointercapture' && event.target !== svg.current) return
    pull.current = null
    if (!now.moving) return
    svg.current.style.cursor = ''
    onPull(now.name, now.turn, true)
  }

  // A finger that has taken a planet must not scroll the page. React cannot listen in this way.
  useEffect(() => {
    const keepPage = event => { if (pull.current && event.cancelable) event.preventDefault() }
    const element = svg.current
    element.addEventListener('touchmove', keepPage, { passive: false })
    return () => element.removeEventListener('touchmove', keepPage)
  }, [])

  function highlightAt(event) {
    if (wasPulled.current) return // the end of a pull, not a click
    const keys = keysAt(event)
    if (!keys.length) return
    const next = keys.length > 1 ? cycle(highlighted, keys) : toggle(highlighted, keys[0])
    onHighlightedChange(next)
    const added = next.filter(key => !highlighted.includes(key))
    if (added.length) onSelect(added.at(-1))
  }

  function showCursor(event) {
    event.currentTarget.style.cursor = onPull && planetAt(event) ? 'grab' : keysAt(event).length ? 'pointer' : ''
  }

  // What the line under the wheel says about a highlighted item; nothing if it is not on the wheel now.
  function describe(key) {
    const sign = showZodiac && ZODIAC_META.find(({ name }) => signKey(name) === key)
    if (sign) return sign.name
    const mansion = mansionRings.flatMap(({ parts }) => parts).find(part => part.key === key)
    if (mansion?.culture === 'egyptian') return [mansionTitle(mansion), 'Egyptian decan', t`${mansion.sign}, from ${mansion.longitude % 30}° to ${mansion.longitude % 30 + 10}°`].join(' · ')
    if (mansion) return [mansionTitle(mansion), mansion.culture === 'chinese' ? mansion.meaning : 'Nakshatra', t`${mansion.longitude.toFixed(2)}° to ${((mansion.longitude + mansion.span) % 360).toFixed(2)}°`].join(' · ')
    const body = drawnSymbols.find(({ name }) => bodyKey(name) === key)
    if (body) return [pair && !body.label && !isComet(body.name) ? spokenName(body.name, pair) : body.title || body.name, placeText(body, false), ...(body.zodiac_sign ? [body.zodiac_sign] : []), ...(isMarkedRetrograde(body) ? ['Retrograde'] : []), ...(data.eclipse?.body === body.name ? [eclipseName(data.eclipse)] : [])].join(' · ')
    const birth = drawnNatal.find(item => item.key === key)
    if (birth) return [pair ? spokenName(natalName(birth.name), pair) : t`Birth ${birth.name}`, placeText(birth, true), birth.zodiac_sign, ...(angles ? [t`House ${birth.house}`] : []), ...(isMarkedRetrograde(birth) ? ['Retrograde'] : [])].join(' · ')
    const drawn = drawnAspects.find(item => item.key === key)
    if (drawn) return `${spokenName(drawn.aspect.planet1, pair)} — ${spokenName(drawn.aspect.planet2, pair)} · ${drawn.aspect.type} · ${drawn.aspect.orb.toFixed(2)}°`
    const season = shownSeasons.find(({ name }) => seasonKey(name) === key)
    if (season) return [season.name, `${season.date}, ${season.time}`].join(' · ')
    const star = shownStars.find(({ name }) => starKey(name) === key)
    if (!star) return null
    return [star.name, `${star.longitude.toFixed(2)}°`, star.zodiac_sign, ...(isRoyal(star) ? ['Royal star'] : []), ...(isCluster(star) ? ['Star cluster'] : []),
      ...starContacts.filter(contact => contact.star === star.name).map(contact => `${contact.body} ${contact.orb.toFixed(2)}°`)].join(' · ')
  }
  const latest = highlighted.map(describe).filter(Boolean).at(-1)

  const menus = <>
      <div className="flex"><Choice name="View" options={dayOnly ? VIEWS_WITHOUT_TIME : VIEWS} value={view} onChange={onViewChange}/></div>
      <ZodiacControls shown={showZodiac} onShownChange={setShowZodiac} decansShown={mansionChoice.egyptian} onDecansShownChange={egyptian => onMansionChoiceChange({ ...mansionChoice, egyptian })} seasonsShown={showSeasons} onSeasonsShownChange={setShowSeasons} zodiac={zodiac} onZodiacChange={onZodiacChange}/>
      <MansionControls choice={mansionChoice} onChange={onMansionChoiceChange}/>
      {angles && <HouseControls shown={housesOn} onShownChange={setHousesOn} system={houseSystem} systemShown={houseSystemShown} onSystemChange={onHouseSystemChange}/>}
      <PlanetControls natal={natal} pair={pair} moving={moving} planets={data.planets.filter(({ name }) => angles || !movingAngle(name))} eclipse={data.eclipse} brightness={brightness} angles={angles} hidden={hidden} onChange={onHiddenChange}/>
      <AspectControls aspects={aspects} brightness={brightness} orbs={orbs} usualOrbs={usualOrbs} onOrbsChange={onOrbsChange} shown={shownAspects}
        onToggleAll={on => onShownAspectsChange(on ? lastShownAspects.current : [])} onToggleType={toggleAspectType}/>
      {stars.length > 0 && <StarControls stars={stars} brightness={brightness} hidden={hiddenStars} onChange={changeHiddenStars}
        onToggleAll={on => onHiddenStarsChange(on ? lastHiddenStars.current : stars.map(star => star.name))}/>}
      {data.points && <PointControls choice={pointChoice} onChange={onPointChoiceChange} onShow={name => onSelect(bodyKey(natal ? natalName(name) : name))} brightness={brightness}
        noHorizon={angles ? null : dayOnly ? 'These need the time of birth, which is not known:' : 'These need a place, so they are not in the World view:'}/>}
      <CometControls comets={data.comets || []} shown={comets} choice={cometChoice} onChange={onCometChoiceChange} passages={cometPassages} noneHere={moving.label !== 'Transits'} brightness={brightness}/>
  </>

  return (
    <section className={phone ? 'h-full flex flex-col' : 'w-full'}>
      {phone ? menusOpen && <Sheet title="Wheel" brightness={brightness} onClose={onMenusClose}><div className="sheet-list">{menus}{menusEnd}</div></Sheet> : <>
        <div className="relative z-20 flex flex-wrap items-start gap-x-2 mb-1" style={neutralPart(brightness)}>
          <div className="menu-row relative flex items-center flex-wrap gap-x-5 lg:gap-x-2 xl:gap-x-[7px] gap-y-2">
            {menus}
          </div>
          {/* It has no height: it stands at the end of the line of menus, or without room there hangs below them and the wheel stays where it is. */}
          {corner && <div className="ms-auto h-0">{corner}</div>}
        </div>
        {startCorner && <div className="relative z-[11] sm:h-0 mt-2 sm:mt-0" style={neutralPart(brightness)}><div className="sm:absolute start-0 top-1">{startCorner}</div></div>}
      </>}
      <div className={phone ? 'contents' : 'w-full max-w-[650px] mx-auto'}>
        <div ref={place} className={phone ? 'relative flex-1 min-h-0' : 'mx-auto'} style={phone ? undefined : { width: wheelWidth(top) }}>
          {phone && corner && <div className="absolute z-10 end-0 top-2" style={neutralPart(brightness)}>{corner}</div>}
          <svg ref={svg} viewBox="6 6 588 588" role="img" aria-label={t`${data.meta.zodiac === 'tropical' ? 'Tropical' : 'Sidereal'} cosmogram${angles ? ', Ascendant on the left' : ', without a place'}`} className={(phone ? 'h-full' : 'h-auto') + ' w-full overflow-visible select-none'} style={{ WebkitTouchCallout: 'none' }}
            onClick={highlightAt} onPointerDown={press} onPointerMove={movePointer} onPointerUp={letGo} onPointerCancel={letGo} onLostPointerCapture={letGo}>
            <circle cx={CX} cy={CY} r={RING_OUTER_R} fill="none" stroke={line} strokeWidth="1"/>
            {showZodiac && <circle cx={CX} cy={CY} r={RING_INNER_R} fill="none" stroke={line} strokeWidth="1"/>}

            {showZodiac && ZODIAC_META.map((sign, i) => {
              const center = point(turnOf(i * 30 + 15), SIGN_R)
              return (
                <g key={sign.name}>
                  <RadialLine turn={turnOf(i * 30)} from={RING_INNER_R} to={RING_OUTER_R} stroke={line} strokeWidth="1"/>
                  <GlyphPath name={sign.name} at={center} size={18} lit={isLit(signKey(sign.name))}
                    fill={isLit(signKey(sign.name)) ? '#fff' : neutral('rgba(214,223,236,0.6)', brightness)}/>
                </g>
              )
            })}

            <g transform={`rotate(${leftLongitude} ${CX} ${CY})`} stroke={neutral(DEGREE_LINE, brightness)}>{showZodiac ? DEGREE_MARKS_BETWEEN_SIGNS : DEGREE_MARKS}</g>

            {mansionRings.map((ring, i) => <MansionRing key={ring.culture} ring={ring} outer={mansionOuter - i * MANSION_RING_WIDTH} turnOf={turnOf} isLit={isLit} line={line} brightness={brightness} phone={phone}/>)}
            {!showZodiac && mansionRings.length > 0 && <circle cx={CX} cy={CY} r={mansionOuter} fill="none" stroke={line} strokeWidth="1"/>}

            {shownStars.length > 0 && <circle cx={CX} cy={CY} r={contentRadius} fill="none" stroke={line} strokeWidth="1"/>}

            {showHouses && houses.map((house, index) => {
              const next = houses[(index + 1) % houses.length]
              const label = point(turnOf(midAngle(cuspOf(house), cuspOf(next))), natal ? houseInner + NATAL_HOUSE_WIDTH / 2 : (contentRadius + houseInner) / 2)
              return (
                <g key={house.number} className="transition-opacity duration-300" opacity={showAngles ? 1 : 0}>
                  <RadialLine turn={turnOf(cuspOf(house))} from={contentRadius} to={houseInner} stroke={neutral(HOUSE_LINE, brightness)} strokeWidth="1"/>
                  <text x={label.x} y={label.y} textAnchor="middle" dominantBaseline="central"
                    fontSize={natal ? 11 : 13} fill={neutral('rgba(170,184,204,0.85)', brightness)}>{house.number}</text>
                </g>
              )
            })}

            {showAngles && ANGLES.filter(name => !hidden.includes(name)).map(name => (
              <RadialLine key={name} data-axis={name} turn={turnOf(longitudeOf(name))} from={0} to={aspectRadius}
                stroke={isLit(bodyKey(name)) ? '#fff' : neutral(AXIS_THROUGH_LINE, brightness)} strokeWidth={isLit(bodyKey(name)) ? 1.6 : 1} strokeDasharray="4 5" strokeDashoffset="-2.5"/>
            ))}

            {leading.map(({ name, turn }) => (
              <RadialLine key={name} data-lead={name} turn={turn} from={contentRadius} to={aspectRadius} stroke={planetColor(name, brightness)} strokeWidth="0.9" strokeDasharray="1.5 3" strokeOpacity={TRANSIT_LEAD_OPACITY}/>
            ))}

            {/* Highlighted ones are drawn last, over the others. */}
            {[...drawnAspects].sort((a, b) => isLit(a.key) - isLit(b.key)).map(({ key, aspect, arc, from, to }) => {
              const lit = isLit(key)
              const color = aspectColor(aspect.type, lit ? 1 : brightness)
              if (isByDeclination(aspect.type)) {
                return <PairLine key={key} type={aspect.type} arc={arc} from={from} to={to} color={color} lit={lit} opacity={lit ? 1 : brightOpacity(1 - 0.4 * aspect.orb / orbs[aspect.type], brightness)}/>
              }
              if (arc) return <ConjunctionArc key={key} arc={arc} color={color} lit={lit}/>
              const minor = MINOR_ASPECTS.includes(aspect.type)
              const ends = { x1: from.x, y1: from.y, x2: to.x, y2: to.y }
              return <g key={key}>
                {lit && <Glow as="line" {...ends} color={color}/>}
                <line data-aspect={aspect.type} {...ends} stroke={color}
                strokeDasharray={minor ? MINOR_DASH : undefined}
                strokeOpacity={minor && !lit ? brightOpacity(0.7, brightness) : undefined}
                strokeWidth={lit ? 2.4 : 1.1} opacity={lit ? 1 : brightOpacity(Math.max(0.4, 1 - aspect.orb / (natal ? 2.5 * orbs[aspect.type] : Math.max(10, 1.25 * orbs[aspect.type]))), brightness)}/>
              </g>
            })}

            {shownSeasons.map(season => (
              <SeasonMark key={season.name} season={season} turn={seasonTurn(season)} lit={isLit(seasonKey(season.name))} brightness={brightness}/>
            ))}

            {shownStars.map(star => (
              <StarMark key={star.name} star={star} turn={starTurn(star)} middle={starMiddle}
                active={isLit(starKey(star.name))} brightness={brightness}/>
            ))}

            {uncertainMoon && <DayArc moon={uncertainMoon} turn={turnOf(uncertainMoon.longitude)} radius={natal ? contentRadius - DAY_ARC_WIDTH / 2 : RING_OUTER_R + DAY_ARC_WIDTH / 2 + 1}
              color={natal ? neutral(NATAL_COLOR, brightness) : planetColor('Moon', brightness)}/>}

            {uncertainOuterMoon && <DayArc moon={uncertainOuterMoon} turn={turnOf(uncertainOuterMoon.longitude)} radius={RING_OUTER_R + DAY_ARC_WIDTH / 2 + 1} color={planetColor('Moon', brightness)}/>}

            {drawnNatal.map(item => {
              const lit = isLit(item.key)
              const { name, at } = item
              const color = lit ? planetColor(name, 1) : neutral(NATAL_COLOR, brightness)
              return <g key={item.key} data-natal={name} opacity={isPoint(name) && !lit ? QUIET_OPACITY : undefined}>
                <title>{`${pair ? spokenName(natalName(name), pair) : t`Birth ${name}`} · ${placeText(item, true)} · ${item.zodiac_sign}${angles ? t` · House ${item.house}` : ''}${isMarkedRetrograde(item) ? ' · Retrograde' : ''}`}</title>
                <circle cx={at.x} cy={at.y} r="11" fill="transparent"/>
                <polyline points={toPoints(item.pointer)} fill="none" stroke={color} strokeWidth={lit ? 1.4 : 0.6}/>
                <GlyphPath name={name} at={at} size={NATAL_SYMBOL} fill={color} lit={lit} moonElongation={moonElongation(natal.planets)} eclipse={natal.eclipse} brightness={lit ? 1 : brightness}/>
              </g>
            })}

            {drawnSymbols.map(item => {
              const { at, name } = item
              const lit = isLit(bodyKey(name))
              const pointer = toPoints(item.pointer)
              if (item.label) {
                const axis = lit ? '#fff' : neutral(AXIS_LINE, brightness)
                return <g key={name}>
                  {showHouses && <RadialLine turn={item.turn} from={contentRadius} to={houseInner} stroke={axis} strokeWidth="1.6"/>}
                  {lit && <Glow as="polyline" points={pointer} color={axis}/>}
                  <polyline points={pointer} fill="none" stroke={axis} strokeWidth={lit ? 2.4 : 1.6}/>
                  <text x={at.x} y={at.y} textAnchor="middle" dominantBaseline="central" fontSize="13" fontWeight={lit ? 700 : undefined}
                    fill={lit ? '#fff' : neutral(AXIS_NAME, brightness)}>{name}</text>
                </g>
              }
              if (isComet(name)) {
                const color = cometColor(lit ? 1 : brightness)
                // The tail lies along the zodiac, on the side away from the Sun.
                const next = point(turnOf(drawn(bodyKey(name)).longitude) + item.tail, RING_OUTER_R)
                const here = point(item.turn, RING_OUTER_R)
                // One that cannot be seen now is pale.
                return <g key={name} data-comet={name} opacity={item.unseen && !lit ? UNSEEN_OPACITY : undefined}>
                  <title>{[item.title, `${item.longitude.toFixed(2)}°`, item.zodiac_sign, item.unseen].filter(Boolean).join(' · ')}</title>
                  <circle cx={at.x} cy={at.y} r="15" fill="transparent"/>
                  <polyline points={pointer} fill="none" stroke={color} strokeWidth={lit ? 1.6 : 0.5} strokeDasharray="2 2.5" vectorEffect="non-scaling-stroke"/>
                  <CometPath at={at} size={28} fill={color} lit={lit} angle={Math.atan2(next.y - here.y, next.x - here.x) * 180 / Math.PI}/>
                </g>
              }
              const active = selectedPlanet === name
              const quiet = isQuiet(name) && !lit
              // Like the angles, quiet marks lose their colour with the slider but do not get brighter.
              const color = planetColor(name, lit ? 1 : quiet ? Math.min(0, brightness) : brightness)
              return <g key={name} data-body={name} opacity={quiet ? QUIET_OPACITY : undefined}>
                <title>{pair ? spokenName(name, pair) : item.title || name} · {placeText(item, false)} · {item.zodiac_sign}{angles && t` · House ${(natal ? houseOf(item.longitude, houses) : item.house) ?? '—'}`}{isMarkedRetrograde(item) && ' · Retrograde'}{data.eclipse?.body === name && ` · ${eclipseName(data.eclipse)}`}</title>
                <circle cx={at.x} cy={at.y} r="15" fill="transparent" style={isPoint(name) || !onPull || !canPull(name) ? undefined : { touchAction: 'none' }}/>
                <polyline points={pointer} fill="none" stroke={color} strokeWidth={lit ? 1.6 : active ? 0.9 : 0.5} vectorEffect="non-scaling-stroke"/>
                {movingAngle(name) ? <text x={at.x} y={at.y} textAnchor="middle" dominantBaseline="central" fontSize="13" fontWeight={lit ? 700 : undefined} fill={color}>{movingAngle(name)}</text>
                  : <GlyphPath name={name} at={at} size={28} fill={color} lit={lit} moonElongation={moonElongation(data.planets)} eclipse={data.eclipse} brightness={lit ? 1 : brightness}/>}
                {retrogradeMarks[name] && <RetrogradeMark at={at} offset={retrogradeMarks[name]} color={brightRetrograde(lit ? 1 : brightness)}/>}
              </g>
            })}
          </svg>
        </div>
        {phone && <div className="shrink-0 flex flex-wrap items-center justify-center gap-x-4 min-h-6 text-[11px] text-slate-200" style={neutralPart(brightness)}>
          {latest ? <>
            <button type="button" role="status" title="Read more" onClick={onTell} className="min-w-0 flex-1 truncate py-1 text-center underline underline-offset-4 decoration-slate-600">{latest}</button>
            <button type="button" aria-label="Clear highlights" onClick={() => onHighlightedChange([])} className="shrink-0 w-10 h-7 flex items-center justify-center text-slate-400">
              <svg viewBox="0 0 12 12" aria-hidden="true" className="w-2.5 h-2.5"><path d="M1 1l10 10M11 1L1 11" stroke="currentColor" strokeWidth="1.3"/></svg>
            </button>
          </> : <><span role="status" className="text-center">{skyNote}</span>{skyAction}</>}
        </div>}
        <div className="relative z-10" style={neutralPart(brightness)}>{timeline}</div>
      </div>
      {!phone && <>
        <div className="flex flex-wrap items-center justify-center gap-x-4 mt-2 min-h-7 text-[11px] text-slate-300" style={neutralPart(brightness)}>
          <span role="status" className="text-center">
            {latest || skyNote || <span className="text-slate-500">{onPull && 'Drag a planet to move through time. '}Click a planet, aspect, star or sign to highlight it.</span>}
          </span>
          {latest && <button type="button" onClick={() => onHighlightedChange([])}
            className="py-1.5 underline underline-offset-2 hover:text-slate-100">Clear highlights</button>}
          {!latest && skyAction}
        </div>
        <div className="flex flex-wrap justify-center gap-x-4 gap-y-1 mt-1 min-h-3 text-[8px] tracking-wider text-slate-500 uppercase" style={neutralPart(brightness)}>
          {shownAspects.map(type => <span key={type} className="flex items-center gap-1"><AspectSample type={type} brightness={brightness}/>{type}</span>)}
        </div>
      </>}
    </section>
  )
}

import { useMemo, useRef, useState } from 'react'
import { PLANET_META, ZODIAC_META } from '../utils/planets'
import { ASPECT_TYPES, MAJOR_ASPECTS, MINOR_ASPECTS } from '../utils/aspects'
import { brightAngle, brightAspect, brightOpacity, brightPlanet, loadBrightness, saveBrightness } from '../utils/brightness'
import { moonElongation } from '../utils/moon'
import { placeSymbols } from '../utils/wheelLayout'
import { CIRCLE_R, clusterDots, hasCircle, isBright, isCluster, isRoyal, isSirius, outerRadius, placeStars, siriusPoints, starColor, starDotRadius } from '../utils/stars'
import AstroGlyph, { GlyphPath } from './AstroGlyph'
import Dropdown from './Dropdown'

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
const STAR_RING_WIDTH = 21
const HOUSE_WIDTH = 28 // with the stars shown; without them the houses reach ASPECT_R

const LINE = 'rgba(210,220,235,0.34)'
const DEGREE_LINE = 'rgba(210,220,235,0.5)'
const AXIS_LINE = 'rgba(225,230,238,0.7)'
const AXIS_THROUGH_LINE = 'rgba(225,230,238,0.38)' // quiet enough to leave the aspects in front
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

function midAngle(a, b) {
  return a + ((b - a + 360) % 360) / 2
}

const ASPECT_COLORS = {
  conjunction: '#d8453f',
  opposition: 'rgba(190,120,125,0.72)',
  trine: 'rgba(105,165,190,0.68)',
  square: 'rgba(190,130,105,0.68)',
  sextile: 'rgba(125,165,145,0.62)',
  semisextile: '#7fb08a',
  semisquare: '#cf9255',
  quintile: '#d1be62',
  sesquiquadrate: '#c46f7c',
  biquintile: '#6fb6c4',
  quincunx: '#a18bd6',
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

function Switch({ on, onChange, children }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={() => onChange(!on)}
      className={'flex items-center gap-2 py-1.5 text-[11px] tracking-[0.12em] uppercase ' + (on ? 'text-slate-100' : 'text-slate-400')}>
      <span className={'relative w-7 h-4 rounded-full border transition-colors ' + (on ? 'bg-slate-300/30 border-slate-300/60' : 'border-slate-500/60')}>
        <span className={'absolute top-[2px] left-[2px] w-2.5 h-2.5 rounded-full transition-transform ' + (on ? 'translate-x-3 bg-slate-100' : 'bg-slate-500')}/>
      </span>
      {children}
    </button>
  )
}

// Leaves the ring exactly at the true longitude, then bends to the symbol if it was moved.
function pointerPoints(trueTurn, symbolTurn, lane) {
  return [
    point(trueTurn, RING_OUTER_R),
    point(trueTurn, RING_OUTER_R + 6),
    point(symbolTurn, POINTER_BEND_R),
    point(symbolTurn, SYMBOL_LANES[lane] - 14),
  ].map(({ x, y }) => `${x},${y}`).join(' ')
}

// The shared planet colours are muted; thin glyphs on a dark ground need more contrast.
function lighten(hex) {
  const channels = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16))
  return `rgb(${channels.map(value => Math.round(value + (255 - value) * 0.3)).join(',')})`
}

function planetColor(name, brightness) {
  return brightPlanet(name, lighten(PLANET_META[name]?.color || '#cbd5e1'), brightness)
}

function aspectColor(type, brightness) {
  return brightAspect(type, ASPECT_COLORS[type] || 'rgba(180,190,205,0.3)', brightness)
}

function RadialLine({ turn, from, to, ...line }) {
  const a = point(turn, from)
  const b = point(turn, to)
  return <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} {...line}/>
}

const VIEWS = [
  { value: 'local', label: 'Local', hint: 'The sky from the chosen city, with the Ascendant and houses' },
  { value: 'world', label: 'World', hint: 'The same moment without a place: no Ascendant, Midheaven or houses' },
]

const ZODIACS = [
  { value: 'sidereal', label: 'Sidereal', hint: 'Signs measured from the stars (Fagan / Bradley)' },
  { value: 'tropical', label: 'Tropical', hint: 'Signs measured from the spring equinox' },
]

function Choice({ name, options, value, onChange }) {
  return (
    <div role="group" aria-label={name} className="flex rounded-full border border-slate-500/60 p-0.5">
      {options.map(option => (
        <button key={option.value} type="button" title={option.hint} aria-pressed={value === option.value} onClick={() => onChange(option.value)}
          className={'px-3 lg:px-2 py-1 rounded-full text-[11px] tracking-[0.12em] uppercase transition-colors ' + (value === option.value ? 'bg-slate-300/30 text-slate-100' : 'text-slate-400 hover:text-slate-200')}>
          {option.label}
        </button>
      ))}
    </div>
  )
}

// Makes the planet symbols and the aspects brighter. The left end is the usual look.
function BrightnessSlider({ value, onChange }) {
  return (
    <label className="flex items-center gap-2 py-1.5 text-[11px] tracking-[0.12em] uppercase text-slate-100">
      Brightness
      <input type="range" min="0" max="100" value={value} onChange={event => onChange(Number(event.target.value))}
        aria-valuetext={`${value}%`} className="quiet-range"/>
    </label>
  )
}

function AspectSample({ type, brightness }) {
  return (
    <svg viewBox="0 0 16 4" aria-hidden="true" className="w-4 h-1 shrink-0">
      <line x1="0" y1="2" x2="16" y2="2" stroke={aspectColor(type, brightness)} strokeWidth={type === 'conjunction' ? 4 : 2}
        strokeDasharray={MINOR_ASPECTS.includes(type) ? MINOR_DASH : undefined}/>
    </svg>
  )
}

// A conjunction has no room for a line across the wheel, so it is a bold arc between
// the two exact degrees, along the inside of the ring. Closer than about a degree it is widened enough to be seen.
function ConjunctionArc({ first, second, radius, color }) {
  const apart = ((second - first + 540) % 360) - 180
  const middle = first + apart / 2
  const half = Math.max(Math.abs(apart) / 2, 0.6)
  const r = radius - CONJUNCTION_WIDTH / 2
  const from = point(middle - half, r)
  const to = point(middle + half, r)
  return <path data-aspect="conjunction" d={`M${from.x},${from.y} A${r},${r} 0 0 0 ${to.x},${to.y}`}
    fill="none" stroke={color} strokeWidth={CONJUNCTION_WIDTH}/>
}

// One switch for all aspects, and a drop-down panel with a switch for each kind.
function AspectControls({ aspects, brightness, minorOrb, shown, onToggleAll, onToggleType }) {
  const row = type => (
    <div key={type} className="flex items-center gap-3">
      <Switch on={shown.includes(type)} onChange={() => onToggleType(type)}>{type}</Switch>
      <span className="ml-auto text-[10px] text-slate-500">{aspects.filter(aspect => aspect.type === type).length}</span>
      <AspectSample type={type} brightness={brightness}/>
    </div>
  )
  return (
    <Dropdown id="aspect-panel" buttonLabel="Choose aspects" panelLabel="Aspects shown on the wheel" panelClass="w-60"
      before={<Switch on={shown.length > 0} onChange={onToggleAll}>Aspects</Switch>}>
      {MAJOR_ASPECTS.map(row)}
      <div className="mt-2 pt-2 pb-1 border-t border-white/10 text-[9px] tracking-[0.2em] text-slate-500 uppercase">
        Minor{minorOrb && ` · orb ${minorOrb}°`}
      </div>
      {MINOR_ASPECTS.map(row)}
    </Dropdown>
  )
}

// A switch for every planet and node and, when there is a place, for every angle.
function PlanetControls({ planets, brightness, angles, hidden, onChange }) {
  const row = (name, glyph) => (
    <Switch key={name} on={!hidden.includes(name)}
      onChange={on => onChange(on ? hidden.filter(item => item !== name) : [...hidden, name])}>
      {glyph}{name}
    </Switch>
  )
  return (
    <Dropdown id="planet-panel" text="Planets" buttonLabel="Choose planets" panelLabel="Planets and angles shown on the wheel" panelClass="w-72">
      <div className="grid grid-cols-2 gap-x-2">
        {planets.map(({ name }) => row(name, <AstroGlyph name={name} size={16} color={planetColor(name, brightness)} moonElongation={moonElongation(planets)}/>))}
      </div>
      {angles && (
        <div className="grid grid-cols-2 gap-x-2 mt-2 pt-2 border-t border-white/10">
          {ANGLES.map(name => row(name))}
        </div>
      )}
      <button type="button" disabled={!hidden.length} onClick={() => onChange([])}
        className="mt-2 pt-2 pb-1 w-full border-t border-white/10 text-left text-[10px] text-slate-300 underline underline-offset-2 hover:text-slate-100 disabled:text-slate-600 disabled:no-underline">
        Show all
      </button>
    </Dropdown>
  )
}

// Every star is a dot of its own colour: the brighter the star, the larger. The four royal
// stars have a circle around the dot, and a star cluster is a group of small dots.
// Sirius is a seven-pointed star. The selected star turns white and a little larger.
function StarDot({ star, x, y, active }) {
  const color = active ? '#fff' : starColor(star)
  if (isSirius(star)) return <polygon points={siriusPoints(x, y, active ? 0.8 : 0)} fill={color}/>
  return (
    <>
      {isCluster(star)
        ? clusterDots(star).map(([dx, dy, r]) => <circle key={dx} cx={x + dx} cy={y + dy} r={r + (active ? 0.25 : 0)} fill={color}/>)
        : <circle cx={x} cy={y} r={starDotRadius(star) + (active ? 1 : 0)} fill={color}/>}
      {hasCircle(star) && <circle cx={x} cy={y} r={CIRCLE_R} fill="none" stroke={color} strokeWidth="1"/>}
    </>
  )
}

function StarMark({ star, turn, middle, active }) {
  const at = point(turn, middle + star.offset)
  return (
    <g data-star={star.name}>
      <title>{star.name}</title>
      <circle cx={at.x} cy={at.y} r="5" fill="transparent"/>
      <StarDot star={star} x={at.x} y={at.y} active={active}/>
    </g>
  )
}

function StarSample({ star }) {
  const half = Math.max(6, outerRadius(star) + 0.1)
  return (
    <svg viewBox={`${-half} ${-half} ${2 * half} ${2 * half}`} aria-hidden="true" className="w-3 h-3 shrink-0">
      <StarDot star={star} x={0} y={0}/>
    </svg>
  )
}

// One switch for the whole star ring, and a drop-down panel with a switch for each star.
function StarControls({ stars, hidden, onChange, onToggleAll }) {
  const group = (title, list) => (
    <>
      <div className="pt-1 pb-1 text-[9px] tracking-[0.2em] text-slate-500 uppercase">{title}</div>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-3">
        {list.map(star => (
          <Switch key={star.name} on={!hidden.includes(star.name)}
            onChange={on => onChange(on ? hidden.filter(name => name !== star.name) : [...hidden, star.name])}>
            <StarSample star={star}/>
            <span className="text-left tracking-[0.04em] normal-case">{star.name}</span>
          </Switch>
        ))}
      </div>
    </>
  )
  return (
    <Dropdown id="star-panel" buttonLabel="Choose stars" panelLabel="Stars shown on the wheel" panelClass="w-80 max-w-full sm:w-[30rem]"
      before={<Switch on={hidden.length < stars.length} onChange={onToggleAll}>Stars</Switch>}>
      <div className="max-h-[60vh] overflow-y-auto">
        {group('Royal', stars.filter(isRoyal))}
        <div className="mt-2 border-t border-white/10"/>
        {group('Brightest', stars.filter(star => isBright(star) && !isRoyal(star)))}
        <div className="mt-2 border-t border-white/10"/>
        {group('Fainter', stars.filter(star => !isBright(star) && !isCluster(star)))}
        {stars.some(isCluster) && <>
          <div className="mt-2 border-t border-white/10"/>
          {group('Star clusters', stars.filter(isCluster))}
        </>}
      </div>
      <button type="button" disabled={!hidden.length} onClick={() => onChange([])}
        className="mt-2 pt-2 pb-1 w-full border-t border-white/10 text-left text-[10px] text-slate-300 underline underline-offset-2 hover:text-slate-100 disabled:text-slate-600 disabled:no-underline">
        Show all
      </button>
    </Dropdown>
  )
}

export default function CosmogramWheel({ data, stars, starContacts, hiddenStars, onHiddenStarsChange, aspects, shownAspects, onShownAspectsChange, hidden, onHiddenChange, onSelectPlanet, selectedPlanet, view, onViewChange, zodiac, onZodiacChange }) {
  const lastShownAspects = useRef(shownAspects)
  const lastHiddenStars = useRef([])
  const [selectedStar, setSelectedStar] = useState(null)
  const [housesOn, setHousesOn] = useState(true)
  const [showZodiac, setShowZodiac] = useState(true)
  const [brightnessPercent, setBrightnessPercent] = useState(loadBrightness)
  const brightness = brightnessPercent / 100
  // The Ascendant, Midheaven and houses exist only for a particular place.
  const angles = view === 'local' ? data.angles : null
  const showHouses = housesOn && Boolean(angles)
  // The ring turns so that the Ascendant is always the left end of the horizon.
  // Without a place, 0° Aries is there.
  const leftLongitude = angles ? angles.asc : 0
  const turnOf = longitude => longitude - leftLongitude

  function changeBrightness(next) {
    setBrightnessPercent(next)
    saveBrightness(next)
  }

  function toggleAspectType(type) {
    const next = ASPECT_TYPES.filter(item => shownAspects.includes(item) !== (item === type))
    // With the last one gone, the common switch should bring the usual ones back.
    lastShownAspects.current = next.length ? next : MAJOR_ASPECTS
    onShownAspectsChange(next)
  }

  function changeHiddenStars(next) {
    // With the last star gone, the common switch should bring all of them back.
    lastHiddenStars.current = next.length < stars.length ? next : []
    onHiddenStarsChange(next)
  }

  // Planets and axis labels share the space outside the ring, so they are spread
  // together. Only the symbols move; every line is drawn at the true longitude.
  const symbols = useMemo(() => {
    const labels = angles ? [
      { label: 'ASC', longitude: angles.asc, fixed: true },
      { label: 'MC', longitude: angles.mc },
      { label: 'DSC', longitude: angles.dsc, fixed: true },
      { label: 'IC', longitude: angles.ic },
    ] : []
    return placeSymbols([...data.planets, ...labels].filter(item => !hidden.includes(item.label || item.name)))
  }, [data.planets, angles, hidden])

  const houses = data.houses || []
  const longitudeOf = name => angles?.[name.toLowerCase()] ?? data.planets.find(p => p.name === name)?.longitude
  // Without the zodiac ring only its outer circle with the degrees stays, and the houses reach it.
  const innerRadius = showZodiac ? RING_INNER_R : RING_OUTER_R
  const shownStars = useMemo(() => placeStars(stars.filter(star => !hiddenStars.includes(star.name))), [stars, hiddenStars])
  const starOuter = showZodiac ? RING_INNER_R : DEGREES_INNER_R
  // The star ring takes its place from the houses and aspects, and gives it back when it is off.
  const contentRadius = shownStars.length ? starOuter - STAR_RING_WIDTH : innerRadius
  const houseInner = shownStars.length ? Math.min(ASPECT_R, contentRadius - HOUSE_WIDTH) : ASPECT_R
  // Without houses, aspects take over their space.
  const aspectRadius = showHouses ? houseInner : contentRadius
  const starMiddle = (starOuter + contentRadius) / 2
  const namedStar = shownStars.find(star => star.name === selectedStar)

  // The marks are too small for a finger, so a tap anywhere in the ring finds the nearest one.
  function selectNearestStar(event) {
    const svg = event.currentTarget.ownerSVGElement
    const tap = new DOMPoint(event.clientX, event.clientY).matrixTransform(svg.getScreenCTM().inverse())
    const distance = star => {
      const at = point(turnOf(star.longitude), starMiddle + star.offset)
      return Math.hypot(at.x - tap.x, at.y - tap.y)
    }
    const [nearest, second] = [...shownStars].sort((a, b) => distance(a) - distance(b))
    // Some stars almost coincide: a second tap in the same place gives the other one.
    if (nearest === namedStar) setSelectedStar(second && distance(second) < 10 ? second.name : null)
    else setSelectedStar(distance(nearest) > 25 ? null : nearest.name)
  }

  return (
    <section className="w-full">
      <div className="flex mb-3">
        <div className="relative flex items-center flex-wrap gap-x-5 lg:gap-x-2 gap-y-2">
          <Choice name="View" options={VIEWS} value={view} onChange={onViewChange}/>
          <Choice name="Zodiac type" options={ZODIACS} value={zodiac} onChange={onZodiacChange}/>
          <Switch on={showZodiac} onChange={setShowZodiac}>Zodiac</Switch>
          {angles && <Switch on={housesOn} onChange={setHousesOn}>Houses</Switch>}
          <PlanetControls planets={data.planets} brightness={brightness} angles={angles} hidden={hidden} onChange={onHiddenChange}/>
          <AspectControls aspects={aspects} brightness={brightness} minorOrb={data.meta.minor_aspect_orb} shown={shownAspects}
            onToggleAll={on => onShownAspectsChange(on ? lastShownAspects.current : [])} onToggleType={toggleAspectType}/>
          {stars.length > 0 && <StarControls stars={stars} hidden={hiddenStars} onChange={changeHiddenStars}
            onToggleAll={on => onHiddenStarsChange(on ? lastHiddenStars.current : stars.map(star => star.name))}/>}
          <BrightnessSlider value={brightnessPercent} onChange={changeBrightness}/>
        </div>
      </div>
      <div className="w-full max-w-[650px] mx-auto">
        <svg viewBox="6 6 588 588" role="img" aria-label={`${data.meta.zodiac === 'tropical' ? 'Tropical' : 'Sidereal'} cosmogram${angles ? ', Ascendant on the left' : ', without a place'}`} className="w-full h-auto overflow-visible">
          <circle cx={CX} cy={CY} r={RING_OUTER_R} fill="none" stroke={LINE} strokeWidth="1"/>
          {showZodiac && <circle cx={CX} cy={CY} r={RING_INNER_R} fill="none" stroke={LINE} strokeWidth="1"/>}

          {showZodiac && ZODIAC_META.map((sign, i) => {
            const center = point(turnOf(i * 30 + 15), SIGN_R)
            return (
              <g key={sign.name}>
                <RadialLine turn={turnOf(i * 30)} from={RING_INNER_R} to={RING_OUTER_R} stroke={LINE} strokeWidth="1"/>
                <GlyphPath name={sign.name} at={center} size={18} fill="rgba(214,223,236,0.6)"/>
              </g>
            )
          })}

          {DEGREES.filter(deg => !showZodiac || deg % 30).map(deg => ( // sign boundaries are already drawn
            <RadialLine key={deg} data-degree={deg} turn={turnOf(deg)} from={RING_OUTER_R} to={RING_OUTER_R - degreeMarkLength(deg)} stroke={DEGREE_LINE} strokeWidth="0.7"/>
          ))}

          {shownStars.length > 0 && <circle cx={CX} cy={CY} r={contentRadius} fill="none" stroke={LINE} strokeWidth="1"/>}

          {showHouses && houses.map((house, index) => {
            const next = houses[(index + 1) % houses.length]
            const label = point(turnOf(midAngle(house.cusp, next.cusp)), (contentRadius + houseInner) / 2)
            return (
              <g key={house.number}>
                <RadialLine turn={turnOf(house.cusp)} from={contentRadius} to={houseInner} stroke={HOUSE_LINE} strokeWidth="1"/>
                <text x={label.x} y={label.y} textAnchor="middle" dominantBaseline="central"
                  fontSize="13" fill="rgba(170,184,204,0.85)">{house.number}</text>
              </g>
            )
          })}

          {angles && ANGLES.filter(name => !hidden.includes(name)).map(name => (
            <RadialLine key={name} data-axis={name} turn={turnOf(angles[name.toLowerCase()])} from={0} to={aspectRadius}
              stroke={AXIS_THROUGH_LINE} strokeWidth="1" strokeDasharray="4 5" strokeDashoffset="-2.5"/>
          ))}

          {aspects.map((aspect, index) => {
            if (!shownAspects.includes(aspect.type)) return null
            const first = longitudeOf(aspect.planet1)
            const second = longitudeOf(aspect.planet2)
            if (first === undefined || second === undefined) return null
            if (aspect.type === 'conjunction') {
              return <ConjunctionArc key={index} first={turnOf(first)} second={turnOf(second)} radius={contentRadius} color={aspectColor(aspect.type, brightness)}/>
            }
            const from = point(turnOf(first), aspectRadius)
            const to = point(turnOf(second), aspectRadius)
            return <line key={index} data-aspect={aspect.type} x1={from.x} y1={from.y} x2={to.x} y2={to.y}
              stroke={aspectColor(aspect.type, brightness)}
              strokeDasharray={MINOR_ASPECTS.includes(aspect.type) ? MINOR_DASH : undefined}
              strokeOpacity={MINOR_ASPECTS.includes(aspect.type) ? brightOpacity(0.7, brightness) : undefined}
              strokeWidth="1.1" opacity={brightOpacity(Math.max(0.4, 1 - aspect.orb / 10), brightness)}/>
          })}

          {shownStars.length > 0 && <g onClick={selectNearestStar} style={{cursor:'pointer'}}>
            <circle cx={CX} cy={CY} r={starMiddle} fill="none" stroke="transparent" strokeWidth={STAR_RING_WIDTH + 6}/>
            {shownStars.map(star => (
              <StarMark key={star.name} star={star} turn={turnOf(star.longitude)} middle={starMiddle}
                active={star === namedStar}/>
            ))}
          </g>}

          {symbols.map(item => {
            const at = point(turnOf(item.displayAngle), SYMBOL_LANES[item.lane])
            const pointer = pointerPoints(turnOf(item.longitude), turnOf(item.displayAngle), item.lane)
            if (item.label) {
              return <g key={item.label}>
                {showHouses && <RadialLine turn={turnOf(item.longitude)} from={contentRadius} to={houseInner} stroke={brightAngle(AXIS_LINE, brightness)} strokeWidth="1.6"/>}
                <polyline points={pointer} fill="none" stroke={brightAngle(AXIS_LINE, brightness)} strokeWidth="1.6"/>
                <text x={at.x} y={at.y} textAnchor="middle" dominantBaseline="central" fontSize="13"
                  fill={brightAngle('rgba(225,230,238,0.9)', brightness)}>{item.label}</text>
              </g>
            }
            const active = selectedPlanet === item.name
            const color = active ? '#fff' : planetColor(item.name, brightness)
            return <g key={item.name} onClick={() => onSelectPlanet(item.name)} style={{cursor:'pointer'}}>
              <title>{item.name} · {item.longitude.toFixed(2)}° · {item.zodiac_sign}{angles && ` · House ${item.house ?? '—'}`}</title>
              <circle cx={at.x} cy={at.y} r="15" fill="transparent"/>
              <polyline points={pointer} fill="none" stroke={color} strokeWidth={active ? 0.9 : 0.5} vectorEffect="non-scaling-stroke"/>
              <GlyphPath name={item.name} at={at} size={28} fill={color} moonElongation={moonElongation(data.planets)}/>
            </g>
          })}
        </svg>
      </div>
      {shownStars.length > 0 && (
        <div role="status" className="text-center mt-2 min-h-4 text-[11px] text-slate-300">
          {namedStar
            ? [namedStar.name, `${namedStar.longitude.toFixed(2)}°`, namedStar.zodiac_sign, ...(isRoyal(namedStar) ? ['Royal star'] : []), ...(isCluster(namedStar) ? ['Star cluster'] : []),
                ...starContacts.filter(contact => contact.star === namedStar.name).map(contact => `${contact.body} ${contact.orb.toFixed(2)}°`)].join(' · ')
            : <span className="text-slate-500">Tap a star to see its name</span>}
        </div>
      )}
      <div className="flex flex-wrap justify-center gap-x-4 gap-y-1 mt-1 min-h-3 text-[8px] tracking-wider text-slate-500 uppercase">
        {shownAspects.map(type => <span key={type} className="flex items-center gap-1"><AspectSample type={type} brightness={brightness}/>{type}</span>)}
      </div>
    </section>
  )
}

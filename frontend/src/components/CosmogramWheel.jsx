import { useMemo, useState } from 'react'
import { PLANET_META, ZODIAC_META } from '../utils/planets'
import { placeSymbols } from '../utils/wheelLayout'

const CX = 300
const CY = 300
// From the outside in: symbols, zodiac ring, houses, aspects.
const SYMBOL_LANES = [260, 293] // the second one is used only where symbols crowd
const POINTER_BEND_R = 242
const RING_OUTER_R = 216
const RING_INNER_R = 170
const HOUSE_NUMBER_R = 152
const ASPECT_R = 134

const LINE = 'rgba(210,220,235,0.34)'
const DEGREE_LINE = 'rgba(210,220,235,0.5)'
const AXIS_LINE = 'rgba(225,230,238,0.7)'
const HOUSE_LINE = 'rgba(190,203,222,0.3)'

function point(longitude, radius) {
  const angle = (270 - longitude) * Math.PI / 180
  return {
    x: CX + radius * Math.cos(angle),
    y: CY + radius * Math.sin(angle),
  }
}

function midAngle(a, b) {
  const delta = ((b - a + 540) % 360) - 180
  return (a + delta / 2 + 360) % 360
}

const ASPECT_COLORS = {
  conjunction: 'rgba(220,220,220,0.22)',
  opposition: 'rgba(190,120,125,0.72)',
  trine: 'rgba(105,165,190,0.68)',
  square: 'rgba(190,130,105,0.68)',
  sextile: 'rgba(125,165,145,0.62)',
}

// Every degree, except where a sign boundary is already drawn.
const DEGREE_MARKS = Array.from({ length: 360 }, (_, deg) => deg).filter(deg => deg % 30)

// Longer marks at 5 and 10 degrees make single degrees easy to count.
function degreeMarkLength(deg) {
  if (deg % 10 === 0) return 9
  return deg % 5 === 0 ? 6.5 : 3.5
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
function pointerPoints({ longitude, displayAngle, lane }) {
  return [
    point(longitude, RING_OUTER_R),
    point(longitude, RING_OUTER_R + 6),
    point(displayAngle, POINTER_BEND_R),
    point(displayAngle, SYMBOL_LANES[lane] - 18),
  ].map(({ x, y }) => `${x},${y}`).join(' ')
}

// The shared planet colours are muted; thin glyphs on a dark ground need more contrast.
function lighten(hex) {
  const channels = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16))
  return `rgb(${channels.map(value => Math.round(value + (255 - value) * 0.3)).join(',')})`
}

function RadialLine({ longitude, from, to, ...line }) {
  const a = point(longitude, from)
  const b = point(longitude, to)
  return <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} {...line}/>
}

function Glyph({ at, size, fill, children }) {
  return <text x={at.x} y={at.y} textAnchor="middle" dominantBaseline="central" fontSize={size} fill={fill}
    style={{fontFamily:'serif',pointerEvents:'none'}}>{children}</text>
}

export default function CosmogramWheel({ data, onSelectPlanet, selectedPlanet }) {
  const [showAspects, setShowAspects] = useState(true)
  const [showHouses, setShowHouses] = useState(true)
  // Planets and axis labels share the space outside the ring, so they are spread
  // together. Only the symbols move; every line is drawn at the true longitude.
  const symbols = useMemo(() => {
    const angles = data.angles ? [
      { label: 'ASC', longitude: data.angles.asc },
      { label: 'MC', longitude: data.angles.mc },
      { label: 'DSC', longitude: data.angles.dsc },
      { label: 'IC', longitude: data.angles.ic },
    ] : []
    return placeSymbols([...data.planets, ...angles])
  }, [data.planets, data.angles])

  const houses = data.houses || []
  const aspects = data.aspects || []
  // Without houses, aspects take over their space and reach the ring.
  const aspectRadius = showHouses ? ASPECT_R : RING_INNER_R

  return (
    <section className="w-full">
      <div className="flex items-center justify-between flex-wrap gap-3 mb-3">
        <div className="flex items-center gap-5">
          <Switch on={showHouses} onChange={setShowHouses}>Houses</Switch>
          <Switch on={showAspects} onChange={setShowAspects}>Aspects</Switch>
        </div>
        <span className="text-[8px] tracking-[0.18em] text-slate-600 uppercase">
          {data.meta.ayanamsha.replace('_', ' ')} · {data.meta.ayanamsha_value.toFixed(4)}°
        </span>
      </div>
      <div className="w-full max-w-[650px] mx-auto">
        <svg viewBox="-12 -12 624 624" role="img" aria-label="Sidereal cosmogram with zodiac, houses, planets and aspects" className="w-full h-auto overflow-visible">
          <circle cx={CX} cy={CY} r={RING_OUTER_R} fill="none" stroke={LINE} strokeWidth="1"/>
          <circle cx={CX} cy={CY} r={RING_INNER_R} fill="none" stroke={LINE} strokeWidth="1"/>

          {ZODIAC_META.map((sign, i) => {
            const center = point(i * 30 + 15, (RING_OUTER_R + RING_INNER_R) / 2)
            return (
              <g key={sign.name}>
                <RadialLine longitude={i * 30} from={RING_INNER_R} to={RING_OUTER_R} stroke={LINE} strokeWidth="1"/>
                <Glyph at={center} size={30} fill="rgba(214,223,236,0.9)">{sign.symbol}</Glyph>
              </g>
            )
          })}

          {DEGREE_MARKS.map(deg => (
            <RadialLine key={deg} longitude={deg} from={RING_OUTER_R} to={RING_OUTER_R - degreeMarkLength(deg)} stroke={DEGREE_LINE} strokeWidth="0.7"/>
          ))}

          {showHouses && houses.map((house, index) => {
            const next = houses[(index + 1) % houses.length]
            const label = point(midAngle(house.cusp, next.cusp), HOUSE_NUMBER_R)
            return (
              <g key={house.number}>
                <RadialLine longitude={house.cusp} from={RING_INNER_R} to={ASPECT_R} stroke={HOUSE_LINE} strokeWidth="1"/>
                <text x={label.x} y={label.y} textAnchor="middle" dominantBaseline="central"
                  fontSize="16" fill="rgba(170,184,204,0.85)">{house.number}</text>
              </g>
            )
          })}

          {showAspects && aspects.map((aspect, index) => {
            const first = data.planets.find(p => p.name === aspect.planet1)
            const second = data.planets.find(p => p.name === aspect.planet2)
            if (!first || !second) return null
            const from = point(first.longitude, aspectRadius)
            const to = point(second.longitude, aspectRadius)
            return <line key={index} x1={from.x} y1={from.y} x2={to.x} y2={to.y}
              stroke={ASPECT_COLORS[aspect.type] || 'rgba(180,190,205,0.3)'}
              strokeWidth="1.1" opacity={Math.max(0.4, 1 - aspect.orb / 10)}/>
          })}

          {symbols.map(item => {
            const at = point(item.displayAngle, SYMBOL_LANES[item.lane])
            const pointer = pointerPoints(item)
            if (item.label) {
              return <g key={item.label}>
                {showHouses && <RadialLine longitude={item.longitude} from={RING_INNER_R} to={ASPECT_R} stroke={AXIS_LINE} strokeWidth="1.6"/>}
                <polyline points={pointer} fill="none" stroke={AXIS_LINE} strokeWidth="1.6"/>
                <text x={at.x} y={at.y} textAnchor="middle" dominantBaseline="central" fontSize="16"
                  fill="rgba(225,230,238,0.9)">{item.label}</text>
              </g>
            }
            const active = selectedPlanet === item.name
            const meta = PLANET_META[item.name]
            const color = active ? '#fff' : lighten(meta?.color || '#cbd5e1')
            return <g key={item.name} onClick={() => onSelectPlanet(item.name)} style={{cursor:'pointer'}}>
              <title>{item.name} · {item.longitude.toFixed(2)}° · {item.zodiac_sign} · House {item.house ?? '—'}</title>
              <circle cx={at.x} cy={at.y} r="18" fill="transparent"/>
              <polyline points={pointer} fill="none" stroke={color} strokeWidth={active ? 1.8 : 1}/>
              <Glyph at={at} size={30} fill={color}>{meta?.symbol || '•'}</Glyph>
            </g>
          })}
        </svg>
      </div>
      <div className="flex flex-wrap justify-center gap-x-4 gap-y-1 mt-1 text-[8px] tracking-wider text-slate-500 uppercase">
        <span><i className="inline-block w-3 h-px align-middle mr-1" style={{background:ASPECT_COLORS.conjunction}}/>Conjunction</span>
        <span><i className="inline-block w-3 h-px align-middle mr-1" style={{background:ASPECT_COLORS.trine}}/>Trine / Sextile</span>
        <span><i className="inline-block w-3 h-px align-middle mr-1" style={{background:ASPECT_COLORS.square}}/>Square</span>
        <span><i className="inline-block w-3 h-px align-middle mr-1" style={{background:ASPECT_COLORS.opposition}}/>Opposition</span>
      </div>
    </section>
  )
}

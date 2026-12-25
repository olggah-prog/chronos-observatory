import { useMemo, useState } from 'react'
import { PLANET_META, ZODIAC_META } from '../utils/planets'

const CX = 300
const CY = 300
const ZODIAC_R = 264
const HOUSE_R = 205
const PLANET_R = 158

function point(longitude, radius) {
  const angle = (270 - longitude) * Math.PI / 180
  return {
    x: CX + radius * Math.cos(angle),
    y: CY + radius * Math.sin(angle),
  }
}

function angleDistance(a, b) {
  return Math.abs(((a - b + 540) % 360) - 180)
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

export default function CosmogramWheel({ data, onSelectPlanet, selectedPlanet }) {
  const [showAspects, setShowAspects] = useState(true)
  const [showHouses, setShowHouses] = useState(true)
  const planets = data.planets
  const positions = useMemo(() => {
    // Nearby bodies share almost the same longitude. Keep their true longitude,
    // but distribute their glyphs across concentric lanes so they remain legible.
    const lanes = [PLANET_R, 132, 184, 106, 202]
    const ordered = [...planets].sort((a, b) => a.longitude - b.longitude)
    const placed = []

    for (const planet of ordered) {
      let radius = PLANET_R
      for (const lane of lanes) {
        const clear = placed
          .filter(item => item.radius === lane)
          .every(item => angleDistance(item.longitude, planet.longitude) >= 9)
        if (clear) {
          radius = lane
          break
        }
      }
      placed.push({
        ...planet,
        radius,
        point: point(planet.longitude, radius),
        meta: PLANET_META[planet.name],
      })
    }

    return placed
  }, [data.planets])

  const zodiac = useMemo(() => ZODIAC_META.map((sign, index) => {
    const longitude = index * 30 + 15
    return { ...sign, point: point(longitude, ZODIAC_R - 24) }
  }), [])

  const houses = data.houses || []
  const aspects = data.aspects || []

  return (
    <section className="w-full">
      <div className="flex items-center justify-between flex-wrap gap-3 mb-3">
        <div className="flex items-center gap-4 text-[9px] tracking-[0.18em] text-slate-500 uppercase">
          <button onClick={() => setShowHouses(v => !v)} className={showHouses ? 'text-slate-200' : 'text-slate-600'}>
            Houses {showHouses ? 'ON' : 'OFF'}
          </button>
          <button onClick={() => setShowAspects(v => !v)} className={showAspects ? 'text-slate-200' : 'text-slate-600'}>
            Aspects {showAspects ? 'ON' : 'OFF'}
          </button>
        </div>
        <span className="text-[8px] tracking-[0.18em] text-slate-600 uppercase">
          {data.meta.ayanamsha.replace('_', ' ')} · {data.meta.ayanamsha_value.toFixed(4)}°
        </span>
      </div>
      <div className="w-full max-w-[650px] mx-auto">
        <svg viewBox="0 0 600 600" role="img" aria-label="Sidereal cosmogram with zodiac, houses, planets and aspects" className="w-full h-auto overflow-visible">
          <defs>
            <radialGradient id="cosmoBg" cx="50%" cy="48%" r="62%">
              <stop offset="0%" stopColor="#111d2a"/>
              <stop offset="72%" stopColor="#08121e"/>
              <stop offset="100%" stopColor="#040a12"/>
            </radialGradient>
            <filter id="cosmoGlow" x="-80%" y="-80%" width="260%" height="260%">
              <feGaussianBlur stdDeviation="3" result="blur"/>
              <feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge>
            </filter>
          </defs>
          <circle cx={CX} cy={CY} r="278" fill="url(#cosmoBg)" stroke="rgba(210,220,235,0.15)" strokeWidth="0.8"/>
          <circle cx={CX} cy={CY} r={ZODIAC_R} fill="none" stroke="rgba(210,220,235,0.20)" strokeWidth="0.7"/>
          <circle cx={CX} cy={CY} r="226" fill="none" stroke="rgba(210,220,235,0.12)" strokeWidth="0.6"/>
          <circle cx={CX} cy={CY} r={HOUSE_R} fill="none" stroke="rgba(210,220,235,0.20)" strokeWidth="0.7"/>
          <circle cx={CX} cy={CY} r={PLANET_R} fill="none" stroke="rgba(210,220,235,0.08)" strokeWidth="0.5"/>

          {zodiac.map((sign, i) => {
            const start = point(i * 30, ZODIAC_R)
            const end = point(i * 30, 226)
            return (
              <g key={sign.name}>
                <line x1={start.x} y1={start.y} x2={end.x} y2={end.y} stroke="rgba(210,220,235,0.17)" strokeWidth="0.7"/>
                <text x={sign.point.x} y={sign.point.y} textAnchor="middle" dominantBaseline="middle"
                  fontSize="22" fill="rgba(205,215,230,0.78)" style={{fontFamily:'serif'}}>{sign.symbol}</text>
              </g>
            )
          })}

          {Array.from({length:360},(_,i)=>i).filter(d=>d%5===0).map(deg=>{
            const outer=point(deg,226)
            const inner=point(deg,deg%30===0?215:deg%10===0?219:222)
            return <line key={deg} x1={outer.x} y1={outer.y} x2={inner.x} y2={inner.y}
              stroke={deg%30===0?'rgba(220,230,240,0.38)':'rgba(220,230,240,0.13)'} strokeWidth={deg%30===0?1:0.55}/>
          })}

          {showHouses && houses.map((house, index) => {
            const next = houses[(index + 1) % houses.length]
            const p1 = point(house.cusp, HOUSE_R)
            const p2 = point(house.cusp, 48)
            const label = point(midAngle(house.cusp, next.cusp), 104)
            const isAngle = [1,4,7,10].includes(house.number)
            return (
              <g key={house.number}>
                <line x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y}
                  stroke={isAngle?'rgba(210,220,235,0.42)':'rgba(180,195,215,0.20)'}
                  strokeWidth={isAngle?1.1:0.65} strokeDasharray={isAngle?undefined:'3 5'}/>
                <text x={label.x} y={label.y} textAnchor="middle" dominantBaseline="middle"
                  fontSize="9" fill={isAngle?'rgba(220,225,235,0.82)':'rgba(145,160,180,0.55)'}>{house.number}</text>
              </g>
            )
          })}

          {showAspects && aspects.map((aspect, index) => {
            const first = positions.find(p => p.name === aspect.planet1)
            const second = positions.find(p => p.name === aspect.planet2)
            if (!first || !second) return null
            return <line key={index} x1={first.point.x} y1={first.point.y}
              x2={second.point.x} y2={second.point.y}
              stroke={ASPECT_COLORS[aspect.type] || 'rgba(180,190,205,0.3)'}
              strokeWidth="0.8" opacity={Math.max(0.25, 0.9 - aspect.orb / 10)}/>
          })}

          {data.angles && [
            ['ASC',data.angles.asc],['MC',data.angles.mc],
            ['DSC',data.angles.dsc],['IC',data.angles.ic],
          ].map(([label,longitude])=>{
            const p=point(longitude,226)
            const q=point(longitude,278)
            return <g key={label}>
              <line x1={p.x} y1={p.y} x2={q.x} y2={q.y} stroke="rgba(225,230,238,0.65)" strokeWidth="1.5"/>
              <text x={q.x} y={q.y} textAnchor="middle" dominantBaseline="middle" fontSize="9"
                fill="rgba(225,230,238,0.88)">{label}</text>
            </g>
          })}

          {positions.map(p => {
            const active = selectedPlanet === p.name
            const color = p.meta?.color || '#cbd5e1'
            return <g key={p.name} onClick={() => onSelectPlanet(p.name)} style={{cursor:'pointer'}}>
              <title>{p.name} · {p.longitude.toFixed(2)}° · {p.zodiac_sign} · House {p.house ?? '—'}</title>
              <circle cx={p.point.x} cy={p.point.y} r={active?14:11}
                fill={active?'rgba(220,230,245,0.14)':'rgba(5,12,22,0.92)'}
                stroke={active?'rgba(230,235,245,0.85)':'rgba(190,205,220,0.32)'} strokeWidth={active?1.2:0.7}/>
              <text x={p.point.x} y={p.point.y} textAnchor="middle" dominantBaseline="middle"
                fontSize="17" fill={color} filter="url(#cosmoGlow)" style={{fontFamily:'serif',pointerEvents:'none'}}>
                {p.meta?.symbol || '•'}
              </text>
            </g>
          })}
          <circle cx={CX} cy={CY} r="3" fill="rgba(220,205,165,0.85)"/>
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

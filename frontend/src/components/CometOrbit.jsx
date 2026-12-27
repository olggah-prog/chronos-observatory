import { useEffect, useState } from 'react'
import { neutral } from '../utils/brightness'
import { cometColor, utcDate } from '../utils/comets'
import { t } from '../i18n'

const SIZE = 300 // half of the drawing
const DAY = 86400000
const REACHES = [
  { days: 200, label: '400 days' },
  { days: 1100, label: '6 years' },
]
// Mean distances from the Sun in AU: circles to measure by, not the true paths of these planets.
const CIRCLES = [['Mercury', 0.387], ['Venus', 0.723], ['Mars', 1.524], ['Jupiter', 5.203]]

const LINE = 'rgba(210,220,235,0.22)'

/**
 * The calculated way of a comet by the Sun, seen from the north of the ecliptic, with the Earth on the same day.
 * Where the comet is south of the ecliptic, its line is dashed. `load(start, end, signal)` gets the track.
 */
export default function CometOrbit({ passage, load }) {
  const [reach, setReach] = useState(REACHES[0].days)
  const [state, setState] = useState({ points: null, error: '' })
  const [position, setPosition] = useState(0.5)
  const middle = Date.parse(passage.perihelion_utc)

  useEffect(() => {
    const request = new AbortController()
    setState({ points: null, error: '' })
    setPosition(0.5)
    load(middle - reach * DAY, middle + reach * DAY, request.signal)
      .then(points => { if (!request.signal.aborted) setState({ points, error: '' }) })
      .catch(err => { if (!request.signal.aborted) setState({ points: null, error: err.message }) })
    return () => request.abort()
  }, [passage.perihelion_utc, reach])

  const { points, error } = state
  const now = points && points[Math.round(position * (points.length - 1))]
  // The distances are true to scale; the drawing reaches as far as the comet does.
  const farthest = points ? Math.max(1.1, ...points.map(({ comet: [x, y] }) => Math.hypot(x, y))) : 1
  const scale = (SIZE - 14) / farthest
  const at = ([x, y]) => ({ x: x * scale, y: -y * scale })
  const parts = [] // pieces of the way on one side of the ecliptic
  for (const [i, point] of (points || []).entries()) {
    const north = point.comet[2] >= 0
    if (!parts.length || parts.at(-1).north !== north) parts.push({ north, corners: i ? [points[i - 1].comet] : [] })
    parts.at(-1).corners.push(point.comet)
  }
  const line = corners => corners.map(at).map(({ x, y }) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ')
  const length = vector => Math.hypot(...vector)
  const gap = now && length(now.comet.map((value, i) => value - now.earth[i]))
  const color = cometColor(0)

  return (
    <div>
      <div className="flex flex-wrap items-center gap-3 mb-2">
        <div role="group" aria-label="Time shown" className="flex rounded-full border border-slate-500/60 p-0.5">
          {REACHES.map(({ days, label }) => (
            <button key={days} type="button" aria-pressed={reach === days} onClick={() => setReach(days)}
              className={'px-3 py-1 rounded-full text-[11px] ' + (reach === days ? 'bg-slate-300/30 text-slate-100' : 'text-slate-400 hover:text-slate-200')}>{label}</button>
          ))}
        </div>
        <span className="text-[11px] text-slate-500">Seen from the north; dashed where the comet is south of the ecliptic</span>
      </div>
      <svg viewBox={`${-SIZE} ${-SIZE} ${2 * SIZE} ${2 * SIZE}`} role="img" aria-label="Orbit of the comet around the Sun" className="w-full max-w-[520px] mx-auto">
        {CIRCLES.filter(([, r]) => r * scale < SIZE && r * scale > 14).map(([name, r]) => (
          <g key={name}>
            <circle r={r * scale} fill="none" stroke={LINE} strokeWidth="0.8"/>
            <text y={-r * scale - 4} textAnchor="middle" fontSize="11" fill="rgb(100,116,139)">{name}</text>
          </g>
        ))}
        {points && <polyline points={line(points.map(point => point.earth))} fill="none" stroke="rgba(120,165,215,0.55)" strokeWidth="1"/>}
        {parts.map(({ north, corners }, i) => (
          <polyline key={i} data-way={north ? 'north' : 'south'} points={line(corners)} fill="none" stroke={color} strokeWidth="1.4" strokeDasharray={north ? undefined : '4 4'}/>
        ))}
        <circle r="4" fill={neutral('#e0bd58', 0)}/>
        {now && <>
          <circle cx={at(now.earth).x} cy={at(now.earth).y} r="3.5" fill="rgb(130,175,225)"/>
          <text x={at(now.earth).x + 8} y={at(now.earth).y + 4} fontSize="12" fill="rgb(130,175,225)">Earth</text>
          <circle cx={at(now.comet).x} cy={at(now.comet).y} r="4.5" fill="#d9fff0"/>
        </>}
      </svg>
      {error && <p className="text-[11px] text-red-300">{error}</p>}
      <input type="range" min="0" max="1" step="0.002" value={position} disabled={!points} onChange={event => setPosition(Number(event.target.value))}
        aria-label="Moment on the orbit" aria-valuetext={now ? utcDate(now.utc) : ''} className="quiet-range" style={{ width: '100%' }}/>
      <div className="min-h-5 text-center text-[12px] text-slate-300 tabular-nums">
        {now && t`${utcDate(now.utc)} · ${length(now.comet).toFixed(2)} from the Sun, ${gap.toFixed(2)} from the Earth (1 = Earth to Sun)`}
      </div>
    </div>
  )
}

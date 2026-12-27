import { memo, useId, useMemo } from 'react'
import { MONTHS, MOON_REACH, RADIUS, RIM, atAngle, fromEcliptic, isOnMap, longitudeOf, monthStart, pathTitle, placeNames, toMap, zonesOf } from '../utils/babylonianSky'
import { brightPlanet, neutral } from '../utils/brightness'
import { PLANET_META, ZODIAC_META } from '../utils/planets'
import { spread } from '../utils/skyYear'
import { GlyphPath } from './AstroGlyph'
import { t } from '../i18n'

const CLAY = '#dcb27a'
const PALE = '#a9bbdc'
const LINE = 'rgba(150,176,226,0.55)'
const PATH_COLORS = { Ea: '#0b1a33', Anu: '#12284d', Enlil: '#1a3768' } // lapis lazuli, lighter to the pole
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII']
const NO_NAMES = { figures: [], paths: [] }
const ROUND = Array.from({ length: 121 }, (_, i) => i * 3)

const pathOf = points => points.map(({ x, y }, i) => `${i ? 'L' : 'M'}${x.toFixed(2)},${y.toFixed(2)}`).join('')
const circle = r => `M0,${-r}A${r},${r} 0 1 1 0,${r}A${r},${r} 0 1 1 0,${-r}Z`
const press = choose => ({ onClick: choose, style: { cursor: 'pointer' } })

// The zones, the way of the Moon and the ring of months. `lit` is { path, month, road, signs }; `bare` leaves out the words.
const Ground = memo(function Ground({ sky, names, shift, size, lit, bare, brightness, onChoose }) {
  const id = useId()
  const { obliquity } = sky
  const clay = neutral(CLAY, brightness)
  const line = neutral(LINE, brightness)
  const along = latitude => pathOf(ROUND.map(longitude => toMap(fromEcliptic(longitude, latitude, obliquity))))
  const angleOf = longitude => fromEcliptic(longitude, 0, obliquity)[0]
  return (
    <>
      {zonesOf(sky).map(({ path, outer, inner }) => (
        <path key={path} data-path={path} d={circle(outer) + (inner ? circle(inner) : '')} fillRule="evenodd" fill={neutral(PATH_COLORS[path], brightness)}
          stroke={lit.path === path ? '#fff' : line} strokeWidth={lit.path === path ? 1.3 : 0.7} {...press(() => onChoose('part:sun'))}/>
      ))}
      <path d={along(MOON_REACH) + 'Z' + along(-MOON_REACH) + 'Z'} fillRule="evenodd" fill={clay} fillOpacity={lit.road ? 0.3 : 0.13} style={{ pointerEvents: 'none' }}/>
      <path d={along(0) + 'Z'} fill="none" stroke={clay} strokeWidth="0.8" strokeOpacity="0.75" style={{ pointerEvents: 'none' }}/>
      {names.map(({ path, r, angle }) => (
        <g key={path} style={{ pointerEvents: 'none' }}>
          <path id={id + path} d={`M0,${r}A${r},${r} 0 1 1 0,${-r}A${r},${r} 0 1 1 0,${r}`} fill="none"/>
          <text fontSize={size * 0.92} letterSpacing={size * 0.16} fill={lit.path === path ? '#fff' : neutral('#8ea6d6', brightness)}>
            <textPath href={`#${id + path}`} startOffset={`${50 + angle / 3.6}%`} textAnchor="middle">{pathTitle(path)}</textPath>
          </text>
        </g>
      ))}

      <path d={circle(RIM)} fill="none" stroke={line} strokeWidth="0.8"/>
      {MONTHS.map((name, month) => {
        const [from, to] = [angleOf(monthStart(month)), angleOf(monthStart(month) + 30)]
        const wide = ((to - from) % 360 + 360) % 360
        const middle = from + wide / 2
        const at = atAngle(middle, (RADIUS + RIM) / 2)
        const [a, b, c, d] = [atAngle(from, RADIUS), atAngle(from, RIM), atAngle(to, RIM), atAngle(to, RADIUS)]
        const isLit = lit.month === month
        const turned = at.y > 0 ? middle + 180 : middle
        const long = name.length * size * 0.56 < wide * Math.PI / 180 * RADIUS
        return (
          <g key={name} data-month={month + 1} {...press(() => onChoose(`month:${month}`))}>
            <title>{t`${name}, month ${ROMAN[month]}`}</title>
            <path d={`M${a.x},${a.y}L${b.x},${b.y}A${RIM},${RIM} 0 0 1 ${c.x},${c.y}L${d.x},${d.y}A${RADIUS},${RADIUS} 0 0 0 ${a.x},${a.y}Z`} fill={isLit ? clay : '#000'} fillOpacity={isLit ? 0.28 : 0.01}/>
            <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={line} strokeWidth="0.8"/>
            {!bare && <text transform={`translate(${at.x} ${at.y}) rotate(${turned})`} textAnchor="middle" dominantBaseline="central" fontSize={size} fill={isLit ? '#fff' : neutral(PALE, brightness)}>{long ? name : ROMAN[month]}</text>}
          </g>
        )
      })}

      {lit.signs && ZODIAC_META.map(({ name }, i) => {
        const [from, middle] = [i * 30 + shift, i * 30 + 15 + shift]
        const [a, b] = [9, -9].map(latitude => toMap(fromEcliptic(from, latitude, obliquity)))
        return (
          <g key={name} data-sign={name} style={{ pointerEvents: 'none' }}>
            <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#fff" strokeWidth="1"/>
            <GlyphPath name={name} at={toMap(fromEcliptic(middle, 0, obliquity))} size={Math.max(17, size * 1.5)} fill="#fff"/>
          </g>
        )
      })}
    </>
  )
})

const Figures = memo(function Figures({ sky, names, size, chosen, lit, brightness, onChoose }) {
  const clay = neutral(CLAY, brightness)
  const pale = neutral(PALE, brightness)
  const at = index => toMap(sky.stars[index].place)
  return (
    <>
      {sky.figures.filter(figure => figure.isOnMap).map(({ id, name, moon, unsure, lines, members }) => {
        const isLit = chosen === id
        const color = isLit ? '#fff' : moon ? clay : pale
        const d = lines.map(chain => pathOf(chain.map(at))).join('')
        const label = names.find(item => item.id === id)
        return (
          <g key={id} data-figure={name} opacity={isLit || !lit.road || moon ? 1 : 0.4} {...press(() => onChoose(`figure:${id}`))}>
            <title>{name}</title>
            <path d={d} fill="none" stroke="#000" strokeOpacity="0.001" strokeWidth="11" strokeLinecap="round" pointerEvents="stroke"/>
            <path d={d} fill="none" stroke={color} strokeOpacity={isLit ? 1 : moon ? 0.85 : 0.5} strokeWidth={isLit ? 1.5 : 0.9} strokeLinejoin="round" strokeDasharray={unsure ? '3 3' : undefined}/>
            {members.map(index => {
              const { x, y } = at(index)
              return <circle key={index} cx={x} cy={y} r={Math.max(0.8, 2.5 - 0.36 * sky.stars[index].magnitude)} fill={isLit ? '#fff' : moon ? neutral('#f3dcb8', brightness) : neutral('#d3def2', brightness)}/>
            })}
            {members.length === 1 && <circle cx={at(members[0]).x} cy={at(members[0]).y} r="6" fill="#000" fillOpacity="0.001" stroke={color} strokeWidth="0.9" strokeDasharray={unsure ? '2 2' : undefined}/>}
            {label && <text x={label.x} y={label.y} textAnchor="middle" dominantBaseline="central" fontSize={size} fill={color} fillOpacity={isLit || moon ? 1 : 0.8} stroke="#0b1a33" strokeOpacity="0.7" strokeWidth={size * 0.28} strokeLinejoin="round" paintOrder="stroke">{name}</text>}
          </g>
        )
      })}
    </>
  )
})

/**
 * The map. `chosen` is what is bright: "part:…", "figure:…", "month:…" or "body:…"; `lit` is what of the ground belongs to it. `shift` is
 * how far the signs are from the equinox, `way` the places of the chosen body through the year, `scale` how many pixels a unit has.
 * `bare` is for a small picture without words.
 */
export default function BabylonianMap({ sky, bodies, elongation, way, shift, chosen, lit, brightness, scale, bare, label, onChoose }) {
  const size = Math.max(scale > 1.1 ? 11 : 9, Math.min(12.5, 9.5 * scale)) / scale
  const names = useMemo(() => bare ? NO_NAMES : placeNames(sky, size), [sky, size, bare])
  const [kind, value] = chosen?.split(':') || []
  const glyph = Math.max(17, Math.min(27, 19 * scale)) / scale
  const real = bodies.map(({ place }) => toMap(place))
  const spots = spread(real, glyph * 1.12)
  // The Sun points to the day on the ring of months.
  const sun = bodies[0]
  const angle = fromEcliptic(longitudeOf(sun.place, sky.obliquity), 0, sky.obliquity)[0]
  const [from, to] = [toMap(sun.place), atAngle(angle, RIM)]
  const gold = brightPlanet('Sun', PLANET_META.Sun.color, Math.max(0.75, brightness))
  return (
    <svg viewBox="-292 -292 584 584" role="img" aria-label={label} className="block w-full h-full select-none">
      <Ground sky={sky} names={names.paths} shift={shift} size={size} lit={lit} bare={bare} brightness={brightness} onChoose={onChoose}/>
      <Figures sky={sky} names={names.figures} size={size} chosen={kind === 'figure' ? Number(value) : null} lit={lit} brightness={brightness} onChoose={onChoose}/>
      {way && <path data-way d={pathOf(way.filter(isOnMap).map(toMap))} fill="none" stroke="#fff" strokeOpacity="0.7" strokeWidth="1" style={{ pointerEvents: 'none' }}/>}
      <line x1={from.x} y1={from.y} x2={to.x} y2={to.y} stroke={gold} strokeWidth="0.9" strokeOpacity="0.8" style={{ pointerEvents: 'none' }}/>
      {bodies.map(({ name }, i) => {
        const at = spots[i]
        const isLit = kind === 'body' && value === name
        return (
          <g key={name} data-body={name} {...press(() => onChoose(`body:${name}`))}>
            <title>{name}</title>
            {Math.hypot(at.x - real[i].x, at.y - real[i].y) > 3 && <>
              <line x1={at.x} y1={at.y} x2={real[i].x} y2={real[i].y} stroke="#fff" strokeOpacity="0.55" strokeWidth="0.8"/>
              <circle cx={real[i].x} cy={real[i].y} r="1.7" fill="#fff"/>
            </>}
            <circle cx={at.x} cy={at.y} r={glyph * 0.58} fill="#060d1a" fillOpacity="0.9" stroke={isLit ? '#fff' : 'none'} strokeWidth="1"/>
            <GlyphPath name={name} at={at} size={glyph} moonElongation={name === 'Moon' ? elongation : undefined} brightness={brightness}
              fill={isLit ? '#fff' : brightPlanet(name, PLANET_META[name].color, Math.max(0.75, brightness))}/>
          </g>
        )
      })}
    </svg>
  )
}

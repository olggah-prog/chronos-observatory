import { memo, useMemo } from 'react'
import { t } from '../i18n'
import { AIR, BODY, BROW, EAR, EYE, FACE, HAIR, LIPS, NIGHT_HOURS, RING, SUN_WAY, insideNut, onRing, outwards, spread, starPath } from '../utils/nut'

const GOLD = '#e0b765'
const SKIN = '#e9d6ac'
const QUIET = '#8fa0b8'
const BIG = starPath(5.6)
const SMALL = starPath(4.3)
const HOUR_AWAY = 10.5 // from a star to the number of its hour
const HOUR_AWAY_LIT = 14 // outside the circle around it
const [REACH, REACH_OF_FINGER] = [8, 17] // how near to a star a click has to be
const FADE = 0.03 // part of the day or night in which the Sun goes down, or is born

const Figure = memo(function Figure({ lit }) {
  return (
    <g fill={SKIN} stroke={SKIN} strokeWidth={lit ? 1.3 : 0.8} strokeLinejoin="round" strokeLinecap="round">
      <path d={BODY} fillOpacity="0.07"/>
      <path d={FACE} fill="#0d1520"/>
      <path d={HAIR} fill="#16202f" strokeOpacity="0.8"/>
      <path d={EAR} fill="#0d1520" strokeWidth="0.5"/>
      <path d={EYE} fillOpacity="0.9" strokeWidth="0.5"/>
      <path d={BROW} fill="none"/>
      <path d={LIPS} fill="none" strokeWidth="0.6"/>
    </g>
  )
})

/**
 * Nut over the Earth, with the decans of `night` (see utils/decans.js) going by below her and the hours of the night in her body.
 * `chosen` is a reading ('hour', 'last', 'highest', 'dawn', 'twelve', 'hidden', 'sun') or the number of a decan.
 * `pixels` is how large a unit of the drawing is on the screen. `bare` is for a small picture without words.
 */
export default function NutSky({ night, chosen, onChoose, pixels, bare, label }) {
  const { decans, twelve, isNight, part, hour, darkness } = night
  const pointed = { last: night.last, highest: night.highest, dawn: night.dawn }[chosen]
  const isLit = decan => chosen === decan.id || pointed?.id === decan.id
    || (chosen === 'twelve' && twelve.some(({ id }) => id === decan.id)) || (chosen === 'hidden' && night.hidden.some(({ id }) => id === decan.id))
  const some = chosen !== null && decans.some(isLit) // then the others step back
  const roomy = pixels > 1.35
  const size = roomy ? Math.max(6.4, 11 / pixels) : 11 / pixels

  const labels = useMemo(() => {
    if (bare) return []
    const words = decans.filter(decan => decan.isUp && (roomy || isLit(decan) || decan.id === night.last?.id || decan.id === night.highest?.id)).sort((a, b) => a.at - b.at)
    const angles = spread(words.map(({ at }) => at), size * 1.15 / (RING - 12) * 180 / Math.PI)
    return words.map((decan, i) => ({ decan, angle: Math.max(3.5, Math.min(176.5, angles[i])) }))
  }, [decans, chosen, roomy, size, bare])

  const sunFade = part === null ? 1 : Math.min(1, part / FADE, (1 - part) / FADE)
  const [sunX, sunY] = part === null ? [0, 0] : isNight ? insideNut(part) : onRing(part * 180, SUN_WAY)

  // The stars stand so close that their fields overlap, and a finger is wider than they are: the nearest one is meant.
  function pickNearest(event) {
    if (bare || event.target.closest('text')) return
    const { x, y } = new DOMPoint(event.clientX, event.clientY).matrixTransform(event.currentTarget.getScreenCTM().inverse())
    const away = ([left, top]) => Math.hypot(left - x, top - y)
    const [near, distance] = decans.map(decan => [decan, away(onRing(decan.at))]).reduce((best, next) => next[1] < best[1] ? next : best)
    if (distance > (window.matchMedia('(pointer: coarse)').matches ? REACH_OF_FINGER : REACH) || (part !== null && away([sunX, sunY]) < distance)) return
    event.stopPropagation()
    onChoose(near.id)
  }

  return (
    <svg onClickCapture={pickNearest} viewBox="-190 -186 380 246" role="img" aria-label={label} className="w-full h-full select-none" style={{ fontFamily: 'inherit' }}>
      <defs>
        <radialGradient id="nut-sun"><stop offset="0" stopColor={GOLD} stopOpacity="0.55"/><stop offset="1" stopColor={GOLD} stopOpacity="0"/></radialGradient>
        <radialGradient id="nut-air" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="160"><stop offset="0" stopColor="#4f86b8" stopOpacity="0.32"/><stop offset="1" stopColor="#4f86b8" stopOpacity="0.1"/></radialGradient>
      </defs>

      <path d={AIR} fill="url(#nut-air)" opacity={1 - darkness}/>
      <path d={`M${-RING},0A${RING},${RING} 0 0 1 ${RING},0`} fill="none" stroke={QUIET} strokeWidth="0.5" strokeOpacity="0.45"/>
      <path d={`M${RING},0A${RING},${RING * 0.42} 0 0 1 ${-RING},0`} fill="none" stroke={QUIET} strokeWidth="0.5" strokeOpacity="0.3" strokeDasharray="1.5 3"/>

      <g onClick={() => onChoose('hour')} className="cursor-pointer">
        <Figure lit={chosen === 'hour' || chosen === 'sun'}/>
        {NIGHT_HOURS.map(({ path, middle }, i) => {
          const isNow = isNight && hour === i + 1
          const isPast = isNight && hour > i + 1
          return (
            <g key={i}>
              <path d={path} fill={GOLD} fillOpacity={isNow ? 0.34 : isPast ? 0.14 : 0} stroke={SKIN} strokeWidth="0.4" strokeOpacity={chosen === 'hour' ? 0.9 : 0.45}/>
              {!bare && (roomy || (i + 1) % 3 === 0 || isNow) && <text x={middle[0]} y={middle[1]} fontSize={roomy ? 6.4 : 8} textAnchor="middle" dominantBaseline="central" fill={isNow ? '#fff' : SKIN} fillOpacity={isNow ? 1 : 0.7}>{i + 1}</text>}
            </g>
          )
        })}
      </g>

      <path d="M-190,0H190" stroke={SKIN} strokeWidth="0.7" strokeOpacity="0.7"/>
      {!bare && <g fontSize={roomy ? 6.6 : 10} fill={QUIET} letterSpacing="0.8">
        <text x="-190" y={roomy ? 10 : 14}>EAST</text>
        <text x="190" y={roomy ? 10 : 14} textAnchor="end">WEST</text>
        <text x="0" y="24" textAnchor="middle" fillOpacity="0.8">DUAT, THE WORLD BELOW</text>
      </g>}

      {labels.map(({ decan, angle }) => {
        const [x, y] = onRing(angle, RING - 11)
        const isLeft = angle <= 90
        return <text key={decan.id} transform={`translate(${x},${y})rotate(${isLeft ? angle : angle - 180})`} fontSize={size} textAnchor={isLeft ? 'start' : 'end'} dominantBaseline="central"
          onClick={() => onChoose(decan.id)} className="cursor-pointer" fill={isLit(decan) ? '#fff' : decan.hour ? GOLD : '#b9c4d4'} fillOpacity={isLit(decan) ? 1 : (some ? 0.55 : 0.9) * (0.5 + 0.5 * darkness)}>{decan.name}</text>
      })}

      {decans.map(decan => {
        const [x, y] = onRing(decan.at)
        const lit = isLit(decan)
        const [hourX, hourY] = outwards(decan.at).map(value => value * (lit ? HOUR_AWAY_LIT : HOUR_AWAY))
        const strength = lit ? 1 : (decan.isUp ? 0.45 + 0.55 * darkness : 0.4) * (some ? 0.65 : 1)
        const isKnown = Boolean(decan.star || decan.part)
        return (
          <g key={decan.id} data-decan={decan.name} transform={`translate(${x},${y})`} onClick={() => onChoose(decan.id)} className="cursor-pointer" opacity={strength}>
            {!bare && <title>{decan.hour ? t`${decan.name}, hour ${decan.hour} of the night` : decan.name}</title>}
            <circle r="8" fill="transparent"/>
            {lit && <circle r="9" fill="none" stroke="#fff" strokeWidth="0.6"/>}
            <path d={isKnown ? BIG : SMALL} stroke={decan.hour ? GOLD : '#dbe4f0'} strokeWidth={isKnown ? 1.4 : 0.7} strokeLinecap="round" fill="none"/>
            {!bare && decan.hour && <text data-hour={decan.hour} x={hourX} y={hourY} fontSize={roomy ? 6.6 : 9} textAnchor="middle" dominantBaseline="central" fill={lit ? '#fff' : GOLD}>{decan.hour}</text>}
          </g>
        )
      })}

      {part !== null && <g transform={`translate(${sunX},${sunY})`} opacity={sunFade} onClick={() => onChoose('sun')} className="cursor-pointer">
        <circle r="20" fill="url(#nut-sun)"/>
        <circle r="6" fill={GOLD}/>
        {chosen === 'sun' && <circle r="9.5" fill="none" stroke="#fff" strokeWidth="0.6"/>}
      </g>}
    </svg>
  )
}

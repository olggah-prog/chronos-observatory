import { useLayoutEffect, useRef, useState } from 'react'
import { brightPlanet, brightRetrograde } from '../utils/brightness'
import { SIGNS, SIZE, degreeOf, placeOf, placesBeside, placesIn } from '../utils/jyotish'
import { PLANET_META } from '../utils/planets'
import { t } from '../i18n'
import { GlyphPath } from './AstroGlyph'

const LINE = 'rgba(203,213,225,0.55)'
const [WIDE, NARROW] = [72, 3] // around the square: with the planets of the day, and in a `bare` chart without them
const PLANET = 34
const OF_DAY = 24
const outline = points => 'M' + points.map(point => point.join(' ')).join('L') + 'Z'

function pressable(key, chosen, label, onChoose) {
  return {
    role: 'button', tabIndex: 0, 'aria-label': label, 'aria-pressed': chosen === key, className: 'cursor-pointer outline-none [&:focus-visible>.area]:stroke-white',
    onClick: event => { event.stopPropagation(); onChoose(key) },
    onKeyDown: event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onChoose(key) } },
  }
}

/**
 * The chart as a square in the northern or the southern `style`. `inside` are the planets of the birth, { key, name, sign, longitude, backwards }, and
 * 'ASC' among them; `outside` those of the day, which stand beside the houses. Without `degrees` the numbers under the symbols are left out.
 * A `bare` one is only a picture: nothing in it can be chosen, and there is no room around it.
 * `first` is the sign of the first house, `lit` the signs that the chosen planet looks at, and `litColor` its colour.
 */
export default function JyotishChart({ style, first, inside, outside, degrees, elongation, dayElongation, chosen, lit, litName, bare, brightness, onChoose, label }) {
  const margin = bare ? NARROW : WIDE
  const press = (...args) => bare ? {} : pressable(...args)
  const drawing = useRef(null)
  const [unit, setUnit] = useState(1) // pixels
  useLayoutEffect(() => {
    const sizes = new ResizeObserver(() => setUnit(Math.min(drawing.current.clientWidth, drawing.current.clientHeight) / (SIZE + 2 * margin) || 1))
    sizes.observe(drawing.current)
    return () => sizes.disconnect()
  }, [])
  const small = Math.min(17, Math.max(11.5, 8.5 / unit)) // the degrees, still to be read on a phone
  const colorOf = name => brightPlanet(name, PLANET_META[name].color, brightness)
  const red = brightRetrograde(brightness)
  const nameOf = name => t({ NNode: 'Rahu', SNode: 'Ketu' }[name] || name)
  return (
    <svg ref={drawing} viewBox={`${-margin} ${-margin} ${SIZE + 2 * margin} ${SIZE + 2 * margin}`} role="group" aria-label={label} className="block w-full h-full select-none">
      {SIGNS.map((name, sign) => {
        const place = placeOf(style, sign, first)
        const house = (sign - first + 12) % 12 + 1
        const here = inside.filter(body => body.sign === sign)
        const { at, scale } = placesIn(place, here.length)
        const day = outside.filter(body => body.sign === sign)
        const beside = placesBeside(place, day.length)
        const key = `house:${house}`
        const isLit = lit.includes(sign)
        const [corner] = place.points
        return (
          <g key={name}>
            <g {...press(key, chosen, t`House ${house}, ${name}`, onChoose)}>
              <path d={outline(place.points)} className="area" stroke="none" fill={chosen === key ? 'rgba(226,232,240,0.09)' : isLit ? colorOf(litName) : 'transparent'} fillOpacity={isLit && chosen !== key ? 0.16 : 1}/>
              <GlyphPath name={name} at={place.sign} size={20} fill="rgba(203,213,225,0.6)"/>
              {/* The first house of a southern chart can be anywhere, so its corner is crossed, as is the custom. */}
              {style === 'south' && house === 1 && <path d={`M${corner[0]} ${corner[1] + 34}L${corner[0] + 34} ${corner[1]}`} stroke={LINE} strokeWidth="1.2"/>}
            </g>
            {here.map(({ key: own, name: body, longitude, backwards }, i) => {
              const { x, y } = at[i]
              const isChosen = chosen === own
              return (
                <g key={own} {...press(own, chosen, body === 'ASC' ? t('Ascendant') : nameOf(body), onChoose)}>
                  <title>{body === 'ASC' ? t('Ascendant') : nameOf(body)}</title>
                  <rect className="area" x={x - 21 * scale} y={y - 19 * scale} width={42 * scale} height={(degrees ? 46 : 38) * scale} rx="5" stroke="none" fill={isChosen ? 'rgba(226,232,240,0.14)' : 'transparent'}/>
                  {body === 'ASC'
                    ? <text x={x} y={y + 5 * scale} textAnchor="middle" fontSize={15 * scale} fill="#e2e8f0">ASC</text>
                    : <GlyphPath name={body} at={{ x, y }} size={PLANET * scale} fill={colorOf(body)} moonElongation={elongation} lit={isChosen} brightness={brightness}/>}
                  {backwards && <text x={x + 13 * scale} y={y - 8 * scale} fontSize={small * scale} fill={red}>R</text>}
                  {degrees && <text x={x + 2} y={y + (20 + small * 0.45) * scale} textAnchor="middle" fontSize={small * scale} fill="rgba(226,232,240,0.8)">{degreeOf(longitude)}°</text>}
                </g>
              )
            })}
            {day.map(({ key: own, name: body, backwards }, i) => {
              const { x, y } = beside[i]
              return (
                <g key={own} {...press(own, chosen, t`${nameOf(body)} on this day`, onChoose)}>
                  <title>{t`${nameOf(body)} on this day`}</title>
                  <rect className="area" x={x - 14} y={y - 14} width="28" height="28" rx="4" stroke="none" fill={chosen === own ? 'rgba(226,232,240,0.14)' : 'transparent'}/>
                  <GlyphPath name={body} at={{ x, y }} size={OF_DAY} fill={colorOf(body)} moonElongation={dayElongation} lit={chosen === own} brightness={brightness}/>
                  {backwards && <text x={x + 8} y={y - 6} fontSize={small * 0.8} fill={red}>R</text>}
                </g>
              )
            })}
          </g>
        )
      })}
      {/* Neighbours share their lines, so all of them are drawn once, over the filled places. */}
      <path d={style === 'north'
        ? `M0 0H${SIZE}V${SIZE}H0ZM0 0L${SIZE} ${SIZE}M${SIZE} 0L0 ${SIZE}M${SIZE / 2} 0L${SIZE} ${SIZE / 2}L${SIZE / 2} ${SIZE}L0 ${SIZE / 2}Z`
        : `M0 0H600V600H0ZM150 150H450V450H150ZM150 0V150M300 0V150M450 0V150M150 450V600M300 450V600M450 450V600M0 150H150M0 300H150M0 450H150M450 150H600M450 300H600M450 450H600`}
        fill="none" stroke={LINE} strokeWidth="1.2" style={{ pointerEvents: 'none' }}/>
    </svg>
  )
}

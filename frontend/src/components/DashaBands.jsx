import { useEffect, useRef, useState } from 'react'
import { brightPlanet } from '../utils/brightness'
import { dateName, dateOf, yearName } from '../utils/calendar'
import { GRAHAS } from '../utils/jyotish'
import { PLANET_META } from '../utils/planets'
import { localTime } from '../utils/time'
import { t } from '../i18n'
import AstroGlyph from './AstroGlyph'

const DAY = 86400000

function Band({ name, note, parts, from, now, instant, clock, chosen, isGreat, brightness, onMove, onChoose }) {
  const line = useRef(null)
  const [width, setWidth] = useState(0)
  useEffect(() => {
    const sizes = new ResizeObserver(() => setWidth(line.current.clientWidth))
    sizes.observe(line.current)
    return () => sizes.disconnect()
  }, [])

  const end = parts.at(-1).end
  const length = end - from
  const shareOf = at => Math.max(0, Math.min(1, (at - from) / length))
  function moveTo(event) {
    const box = line.current.getBoundingClientRect()
    const share = Math.max(0, Math.min(1, (event.clientX - box.left) / box.width))
    const at = Math.min(from + share * length, end - 1)
    onMove(at)
    return at
  }
  // A press on a period also tells about it. A pull through the years only moves time.
  const pressed = useRef(null)
  const step = Math.max(DAY, length / 200)
  const keys = { ArrowLeft: -step, ArrowDown: -step, ArrowRight: step, ArrowUp: step, PageDown: -10 * step, PageUp: 10 * step }
  return (
    <div className="time-row flex items-center gap-2 sm:gap-3">
      <span title={note} className="w-[4.5rem] sm:w-28 shrink-0 text-[10px] leading-tight text-slate-300">{name}</span>
      <div ref={line} dir="ltr" role="slider" tabIndex={0} aria-label={name} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(shareOf(instant) * 100)}
        aria-valuetext={t`${GRAHAS[now.lord].sanskrit}, ${dateName(localTime(instant, clock))}`}
        onPointerDown={event => {
          if (event.button) return
          event.currentTarget.setPointerCapture(event.pointerId)
          pressed.current = { x: event.clientX }
          moveTo(event)
        }}
        onPointerMove={event => { if (pressed.current && (pressed.current.pulled ||= Math.abs(event.clientX - pressed.current.x) > 4)) moveTo(event) }}
        onPointerUp={event => { if (pressed.current && !pressed.current.pulled) onChoose(moveTo(event)); pressed.current = null }}
        onPointerCancel={() => { pressed.current = null }}
        onKeyDown={event => {
          if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); return onChoose(instant) }
          if (!keys[event.key]) return
          event.preventDefault()
          onMove(Math.max(from, Math.min(end - 1, instant + keys[event.key])))
        }}
        className={'relative flex-1 min-w-0 cursor-pointer touch-none select-none outline-offset-2 ' + (isGreat ? 'h-10' : 'h-7')}>
        {parts.filter(part => part.end > from).map(part => {
          const [left, right] = [shareOf(part.start), shareOf(part.end)]
          const color = brightPlanet(part.lord, PLANET_META[part.lord].color, brightness)
          const isNow = part === now
          const pixels = (right - left) * width
          return (
            <span key={part.start} title={t`${GRAHAS[part.lord].sanskrit}, ${dateName(localTime(part.start, clock))} to ${dateName(localTime(part.end, clock))}`}
              className="absolute top-0 h-full" style={{ left: `${left * 100}%`, width: `${(right - left) * 100}%` }}>
              <span className="absolute inset-x-0 top-0 h-7 border-l border-slate-400/50 flex items-center justify-center" style={{ background: isNow ? `color-mix(in srgb, ${color} ${chosen ? 42 : 26}%, transparent)` : undefined }}>
                {pixels > 15 && <AstroGlyph name={part.lord} size={16} color={color}/>}
              </span>
              {isGreat && pixels > 34 && <span className="absolute left-0 top-7 text-[9px] leading-3 tabular-nums text-slate-400">{yearName(dateOf(localTime(Math.max(part.start, from), clock)).year)}</span>}
            </span>
          )
        })}
        <span className="absolute top-0 right-0 h-7 border-r border-slate-400/50"/>
        <span className="absolute top-0 h-7 w-px bg-white pointer-events-none" style={{ left: `${shareOf(instant) * 100}%` }}/>
      </div>
    </div>
  )
}

/**
 * The Vimshottari periods as three lines: those of a life from the birth on, the parts of the present one, and the parts of that part.
 * `levels` are { parts, now } from the greatest to the smallest. The white mark is `instant`; onMove(instant) moves it, and onChoose(level) tells about a period.
 */
export default function DashaBands({ levels, birth, instant, clock, chosen, brightness, onMove, onChoose }) {
  const NAMES = [[t('Period@dasha'), 'Mahadasha, years'], ['Its part', 'Antardasha, months and years'], ['Part of the part', 'Pratyantardasha, weeks and months']]
  return (
    <div className="space-y-1">
      {levels.map(({ parts, now }, i) => (
        <Band key={i} name={NAMES[i][0]} note={NAMES[i][1]} parts={parts} now={now} from={Math.max(birth, parts[0].start)} instant={instant} clock={clock} isGreat={i === 0} chosen={chosen === `period:${i}`}
          brightness={brightness} onMove={onMove} onChoose={at => onChoose(i, at)}/>
      ))}
    </div>
  )
}

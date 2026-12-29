import { useEffect, useRef, useState } from 'react'
import { THEME_SOURCES } from '../data/archetypes'
import { ASPECT_MEANINGS } from '../data/facts'
import { useSize } from '../hooks/useSize'
import { aspectColor } from '../utils/aspects'
import { brightPlanet, neutral } from '../utils/brightness'
import { FIRST_YEAR, LAST_YEAR, dateName, dateOf, yearName } from '../utils/calendar'
import { PLANET_META } from '../utils/planets'
import { ORBS, PAIRS, aspectsIn, happenedIn } from '../utils/spirit'
import { localTime } from '../utils/time'
import AstroGlyph from './AstroGlyph'
import YearChoice from './YearChoice'
import { t } from '../i18n'

const LINK = 'underline underline-offset-2 decoration-slate-600 hover:text-white'
const AROUND = 30 // years of the ribbon on either side of the chosen one
const ROW = 14
const CLICK = 4 // so many pixels a hand may move in a click

// What astrological tradition sees in two planets together, in our own words.
const TOGETHER = {
  'Jupiter-Saturn': 'Growth and limits: order is built, and old structures are put to the test.',
  'Jupiter-Uranus': 'Sudden openings: discoveries, bold steps and a taste for freedom.',
  'Jupiter-Neptune': 'Faith, ideals and imagination swell, and with them illusions.',
  'Jupiter-Pluto': 'Power on a large scale: ambition, wealth and influence.',
  'Saturn-Uranus': 'The old order meets the new freedom: structures crack or are rebuilt.',
  'Saturn-Neptune': 'Dream meets reality: ideals take form or dissolve.',
  'Saturn-Pluto': 'Hard times and endurance: power tightens, and everything is tested to the core.',
  'Uranus-Neptune': 'Awakening of the spirit: borders melt, and new visions, faiths and arts appear.',
  'Uranus-Pluto': 'Upheaval and liberation: strong forces break out in politics, science, art and customs.',
  'Neptune-Pluto': 'The slowest tide: the faith and the world view of a whole age sink and rise again.',
}

const thisYear = () => dateOf(Date.now()).year
const inTable = year => Math.max(FIRST_YEAR, Math.min(LAST_YEAR, year))
const yearsOf = ({ first, last }) => first === last ? yearName(first) : <>{yearName(first)} – {yearName(last)}</>

/** The aspects of the `pairs` for 60 years around the chosen one, a row for each pair. It is pulled to the side, and a click chooses an aspect with its middle year. */
function Ribbon({ pairs, year, brightness, chosen, onYear, onChoose }) {
  const [box, width] = useSize()
  const pull = useRef(null) // { x, year, moved } while a finger or the mouse is down
  const [first, last] = [year - AROUND, year + AROUND]
  const scale = width / (2 * AROUND + 1)
  const x = at => (at - first) * scale
  const height = pairs.length * ROW
  const today = thisYear()
  const decades = Array.from({ length: 7 }, (_, i) => Math.ceil(first / 10) * 10 + i * 10).filter(decade => decade % 20 === 0 && x(decade) > 14 && x(decade) < width - 14)

  const down = event => { pull.current = { x: event.clientX, year, moved: false } }
  const move = event => {
    if (!pull.current || !scale) return
    const by = event.clientX - pull.current.x
    if (!pull.current.moved && Math.abs(by) > CLICK) {
      pull.current.moved = true
      event.currentTarget.setPointerCapture(event.pointerId)
    }
    if (pull.current.moved) onYear(inTable(pull.current.year - Math.round(by / scale)))
  }

  return (
    <div className="time-row mt-2 flex gap-2">
      <ul aria-hidden="true" className="shrink-0">
        {pairs.map(({ id, fast, slow }) => (
          <li key={id} className="flex gap-0.5" style={{ height: ROW }}>
            {[fast, slow].map(name => <AstroGlyph key={name} name={name} size={12} color={brightPlanet(name, PLANET_META[name].color, brightness)}/>)}
          </li>
        ))}
      </ul>
      <div ref={box} className="relative flex-1 min-w-0" style={{ height: height + 14 }}>
        {width > 0 && (
          <svg width={width} height={height + 14} direction="ltr" aria-hidden="true" data-ribbon onPointerDown={down} onPointerMove={move} onPointerCancel={() => { pull.current = null }}
            onPointerUp={() => { setTimeout(() => { pull.current = null }) }} className="absolute inset-0 tabular-nums cursor-ew-resize select-none" style={{ touchAction: 'pan-y' }}>
            <rect width={width} height={height} fill="transparent"/>
            {pairs.map((pair, row) => aspectsIn(pair, first, last).map(aspect => {
              const [from, to] = [aspect.from, aspect.to].map(time => Math.max(-2, Math.min(width + 2, x(1970 + time / 31556952000))))
              const isActive = aspect.first <= year && aspect.last >= year
              return (
                <rect key={aspect.id} x={from} y={row * ROW + 3} width={Math.max(1, to - from - 0.8)} height={ROW - 6} rx="1.5" fill={aspectColor(aspect.type, brightness)}
                  opacity={chosen === aspect.id ? 1 : isActive ? 0.9 : 0.4} stroke={chosen === aspect.id ? '#fff' : 'none'} strokeWidth="0.8" className="cursor-pointer"
                  onClick={() => { if (!pull.current?.moved) onChoose(aspect) }}>
                  <title>{`${t(pair.fast)} — ${t(pair.slow)}, ${t(aspect.type)}, ${yearName(aspect.first)} – ${yearName(aspect.last)}`}</title>
                </rect>
              )
            }))}
            <line x1={x(year + 0.5)} x2={x(year + 0.5)} y1="0" y2={height} stroke={neutral('rgba(255,255,255,0.8)', brightness)} pointerEvents="none"/>
            {today !== year && today >= first && today <= last && <line x1={x(today + 0.5)} x2={x(today + 0.5)} y1="0" y2={height} stroke="rgba(255,255,255,0.45)" strokeDasharray="2 3" pointerEvents="none"/>}
            {decades.map(decade => <text key={decade} x={x(decade)} y={height + 11} textAnchor="middle" fontSize="9.5" fill="rgba(148,163,184,0.9)">{yearName(decade)}</text>)}
          </svg>
        )}
      </div>
    </div>
  )
}

function About({ aspect, clock, onPick }) {
  const events = happenedIn(aspect)
  const dates = aspect.exact.length > 5 ? [aspect.exact[0], aspect.exact.at(-1)] : aspect.exact
  const date = time => dateName(localTime(time, clock))
  return (
    <div className="ms-3 mb-2 ps-3 pe-1 border-s border-white/10 text-[11px] leading-relaxed text-slate-300">
      <p>{TOGETHER[`${aspect.fast}-${aspect.slow}`]}</p>
      <p className="mt-1 text-slate-400"><span className="inline-block first-letter:uppercase">{aspect.type}</span>: {ASPECT_MEANINGS[aspect.type]}.</p>
      {dates.length > 0 && <p className="mt-1 tabular-nums text-slate-400">Exact: {dates.map((time, i) => (
        <span key={time}>{i > 0 && (dates.length < aspect.exact.length ? ' … ' : ', ')}<button type="button" onClick={() => onPick(time)} title="Chart for this moment" className={LINK}>{date(time)}</button></span>
      ))}</p>}
      {events.length > 0 ? <>
        <h3 className="mt-2 text-[9px] tracking-[0.2em] uppercase text-slate-500">In those years</h3>
        <ul className="mt-0.5">
          {events.map(({ title, year, last, instant }) => (
            <li key={title + year} className="grid grid-cols-[4.6rem_minmax(0,1fr)] gap-2">
              <span className="tabular-nums text-slate-400">{yearsOf({ first: year, last })}</span>
              {instant === undefined ? <span>{title}</span> : <button type="button" onClick={() => onPick(instant)} title="Chart for this moment" className={LINK + ' text-start'}>{title}</button>}
            </li>
          ))}
        </ul>
      </> : <p className="mt-2 text-slate-500">Our list has no events for those years.</p>}
    </div>
  )
}

/**
 * The great aspects of the slow planets in a year, what tradition sees in them, and what happened meanwhile. It opens at the year of `instant`, the moment of the chart.
 * `onPick(instant)` moves the chart.
 */
export default function SpiritOfTimes({ instant, clock, brightness, onPick }) {
  const chartYear = dateOf(localTime(instant, clock)).year
  const [year, setYear] = useState(chartYear)
  const [chosen, setChosen] = useState(null) // the id of the unfolded aspect
  const [withJupiter, setWithJupiter] = useState(false) // its aspects are short and many
  const list = useRef(null)
  const today = thisYear()
  const pairs = withJupiter ? PAIRS : PAIRS.filter(({ fast }) => fast !== 'Jupiter')
  const active = pairs.flatMap(pair => aspectsIn(pair, year, year))

  useEffect(() => setYear(chartYear), [chartYear])
  useEffect(() => { list.current.querySelector('[aria-expanded=true]')?.scrollIntoView({ block: 'nearest' }) }, [chosen])

  function choose(aspect) {
    if (aspect.first > year || aspect.last < year) setYear(Math.floor((aspect.first + aspect.last) / 2))
    setChosen(aspect.id)
  }

  return (
    <div data-spirit>
      <YearChoice year={year} onChange={setYear}/>
      <p className="h-4 text-center text-[10px] text-slate-400">{year === today ? 'Now' : <button type="button" onClick={() => setYear(today)} className={LINK}>Back to now</button>}</p>
      <Ribbon pairs={pairs} year={year} brightness={brightness} chosen={chosen} onYear={setYear} onChoose={choose}/>
      <ul ref={list} aria-label="Aspects of this year" className="mt-2">
        {active.map(aspect => (
          <li key={aspect.id}>
            <button type="button" aria-expanded={chosen === aspect.id} onClick={() => setChosen(chosen === aspect.id ? null : aspect.id)}
              className="group w-full px-1 py-1 rounded flex items-center gap-2 text-start text-[11px] hover:bg-white/10">
              <span className="shrink-0 flex items-center gap-0.5">
                <AstroGlyph name={aspect.fast} size={16} color={brightPlanet(aspect.fast, PLANET_META[aspect.fast].color, brightness)}/>
                <AstroGlyph name={aspect.type} size={13} color={aspectColor(aspect.type, brightness)}/>
                <AstroGlyph name={aspect.slow} size={16} color={brightPlanet(aspect.slow, PLANET_META[aspect.slow].color, brightness)}/>
              </span>
              <span className="flex-1 min-w-0 text-slate-100">{aspect.fast} — {aspect.slow}</span>
              <span className="shrink-0 tabular-nums text-slate-400">{yearsOf(aspect)}</span>
              <svg viewBox="0 0 12 12" aria-hidden="true" className="w-2.5 h-2.5 shrink-0 text-slate-400 group-aria-expanded:rotate-180"><path d="M2 4l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.4"/></svg>
            </button>
            {chosen === aspect.id && <About aspect={aspect} clock={clock} onPick={onPick}/>}
          </li>
        ))}
      </ul>
      <p className="mt-1 text-center"><button type="button" onClick={() => setWithJupiter(!withJupiter)} title="They last about a year" className={'py-1 text-[11px] text-slate-400 ' + LINK}>{withJupiter ? 'Hide the aspects of Jupiter' : 'Show the aspects of Jupiter too'}</button></p>
      <p className="mt-2 text-[10px] leading-relaxed text-slate-500">
        The meanings are astrological tradition, not proven fact, told in our own words after {THEME_SOURCES.map(({ name, url }, i) => <span key={url}>{i > 0 && ', '}<a href={url} target="_blank" rel="noreferrer" className={LINK}>{name}</a></span>)}.
        {' '}The events are our choice, one list for all aspects. {t`An aspect counts here within ${ORBS.conjunction}° for a conjunction and an opposition, ${ORBS.square}° for a square and a trine, ${ORBS.sextile}° for a sextile.`}
      </p>
    </div>
  )
}

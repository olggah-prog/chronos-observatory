import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useYears } from '../hooks/useYears'
import { MONTHS, OLD_NAMES, PATH_OF_MONTH, PLANETS, SEASONS, bodiesAt, idealDay, pathAt, risingsOf, skyOfYear, toMap } from '../utils/babylonianSky'
import { neutralPart } from '../utils/brightness'
import { dateName, dateOf } from '../utils/calendar'
import { ZODIAC_META } from '../utils/planets'
import { covers, norm } from '../utils/skyYear'
import { inRange, instantOf, localTime, moveTime, yearSpan } from '../utils/time'
import BabylonianMap from './BabylonianMap'
import Choice from './Choice'
import { t } from '../i18n'

const DAY = 86400000
const PLAY_DAY = 260 // ms for a day
const CLOSE = 2.4 // how much larger the map is when it is near
const VIEWS = [
  { value: false, label: 'Whole', hint: 'The whole sky' },
  { value: true, label: t('Close@view'), hint: 'Larger, to be moved around' },
]
const ROUND = 'h-9 shrink-0 flex items-center justify-center rounded-full text-slate-100 hover:bg-white/10 disabled:opacity-40 '

function Arrow({ back, label, disabled, onClick }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} aria-label={label} title={label} className={ROUND + 'w-7'}>
      <svg viewBox="0 0 12 20" aria-hidden="true" className="w-1.5 h-2.5"><path d={back ? 'M10 2L2 10l8 8' : 'M2 2l8 8-8 8'} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/></svg>
    </button>
  )
}

const signOf = longitude => ZODIAC_META[Math.floor(norm(longitude) / 30) % 12].name
const the = name => ['Anunitu', 'Pabilsag', 'Shupa', 'Zababa', 'Dignity', 'Eridu'].includes(name) ? t(name) : t`the ${name}`
const listed = items => items.length > 1 ? t`${items.slice(0, -1).join(', ')} and ${items.at(-1)}` : items[0]
const dayText = ([month, day]) => `${day} ${MONTHS[month - 1]}`

// What the map tells: { part, name, value, hint, lines }; `hint` says what it is, and `lines` how to read it.
function readings(bodies, date, shift, dayOnly) {
  const [sun, moon] = bodies
  const path = PATH_OF_MONTH[date.month]
  return [
    {
      part: 'moon', name: 'The Moon is near', value: moon.near.name, hint: 'Its nearest constellation on the map',
      lines: [
        'Before there were signs, people said beside which stars the Moon stood that night. It goes around the whole circle in 27 days and passes all the golden constellations.',
        dayOnly && 'The hour is not known, so the Moon can be up to 7° away from here, about half the width of a constellation.',
      ],
    },
    {
      part: 'sun', name: 'Path of the Sun', value: t(path) + ': ' + t(SEASONS[path]), hint: 'Three roads of the sky, three gods',
      lines: [
        'The sky was shared by three gods. The blue zones are their paths: Enlil has the stars around the north pole, Anu the middle, Ea the south.',
        t`The Sun goes from path to path, and this makes the seasons. In the path of Enlil the text gives “${SEASONS.Enlil}”, in that of Anu “${SEASONS.Anu}”, in that of Ea “${SEASONS.Ea}”.`,
        'The text gives no borders in degrees. We draw them where its Sun changes paths, about 16° from the equator. With these borders, 39 of the 42 constellations drawn here that have a path in the text stood in it in 1000 BC.',
      ],
    },
    {
      part: 'date', name: 'Day of the ideal year', value: `${date.day} ${MONTHS[date.month]}`, hint: 'The golden line from the Sun shows it',
      lines: [
        'The ring around the map is the year of the text: 12 months of 30 days, 360 days in all, with the spring equinox on 15 Nisannu.',
        'It was a year for reckoning. Real months began with the new crescent, so a real Babylonian date can differ by some weeks.',
        'Choose a month on the ring to see which stars came back to the morning sky in it.',
      ],
    },
    {
      part: 'road', name: 'Path of the Moon', value: '18 constellations', hint: 'What there was before the zodiac',
      lines: [
        'The golden band is where the Moon can go. The text names 18 constellations, “the gods who stand in the path of the Moon”. They are golden here.',
        'This is not yet a zodiac. They have different sizes, some stand beside each other, and nothing is measured in degrees. Orion, Perseus and Auriga are among them too.',
        'Some scholars count 17, because the Tails may belong to the Swallow.',
      ],
    },
    {
      part: 'signs', name: 'Twelve equal signs', value: t`Sun in ${signOf(sun.longitude - shift)}`, hint: 'They came later, about 400 BC',
      lines: [
        'Some centuries after this text the Babylonians divided the same road into twelve equal parts of 30°, and named them after constellations on it. That is the zodiac. Its signs are now drawn in white.',
        'It was tied to the stars, not to the seasons. The sidereal zodiac of this site, Fagan / Bradley, was made in the 20th century to bring it back, and it agrees with the one reckoned from clay tablets (P. Huber, 1958) to a hundredth of a degree.',
      ],
    },
    {
      part: 'planets', name: 'Planets', value: 'Five, with old names', hint: 'Where each of them stands now',
      lines: [
        'The text knows five planets, which “change their place and cross the sky”.',
        ...bodies.filter(({ name }) => PLANETS.includes(name)).map(({ name, path: own, near }) => t`${name}, ${OLD_NAMES[name]}: near ${the(near.name)}, path of ${own}.`),
      ],
    },
  ]
}

function aboutFigure({ name, old, moon, god, path, rises, sky, note, unsure, middle }, border) {
  const now = pathAt(middle, border)
  return {
    name, under: `${old}${moon ? t` · ${moon} of 18 on the path of the Moon` : ''}`,
    lines: [
      `${t(sky)}.`, note, god && t`In the text: ${god}.`,
      path ? t`Path of ${path} in the text.${now === path ? '' : t` In the year of this map its middle is in the path of ${now}, because the axis of the Earth turns slowly and the stars shift.`}` : 'It is only in the list of the path of the Moon.',
      rises && t`By the text it comes back to the morning sky on ${dayText(rises)}.`,
      unsure && t`Not certain. ${unsure}`,
    ],
  }
}

function aboutBody({ name, path, near }) {
  return {
    name, under: t`${OLD_NAMES[name]} in Babylonia`,
    lines: [t`Near ${the(near.name)}, in the path of ${path}.`, 'The white line is its way through this year.'],
  }
}

function aboutMonth(month) {
  const risings = risingsOf(month)
  const path = PATH_OF_MONTH[month]
  return {
    name: MONTHS[month], under: t`Month ${month + 1} of 12`,
    lines: [
      t`The Sun is in the path of ${path}: “${SEASONS[path]}”.`,
      risings.length ? 'Stars that come back to the morning sky, by the text:' : 'The text has no stars for it that are drawn here.',
      ...risings.map(({ day, names }) => `${day} ${MONTHS[month]}: ${listed(names.map(the))}.`),
      risings.length > 0 && 'For some weeks the Sun had hidden them. The first morning when a star is seen again told people the time of the year.',
    ],
  }
}

/**
 * The sky of the Babylonian tablets MUL.APIN with the Sun, the Moon and the planets of the chart. It opens at `instant` and does not
 * move the chart until `onPick(instant)`. `load(from)` gets the year that begins at that instant, see chinese_sky.py.
 */
export default function BabylonianSkyWindow({ instant: chartInstant, clock, dayOnly, brightness, load, onPick, onClose }) {
  const dialog = useRef(null)
  const frame = useRef(null)
  const [wide, setWide] = useState(0) // pixels of the whole map
  const [near, setNear] = useState(false)
  const [instant, setInstant] = useState(chartInstant)
  const [playing, setPlaying] = useState(false)
  const [chosen, setChosen] = useState(null)
  const years = useYears(load, clock, year => ({ sky: skyOfYear(year) }))

  const local = localTime(instant, clock)
  const number = dateOf(local).year
  const span = yearSpan(number, clock)
  const loaded = years.of(number)
  const shown = useRef(null)
  if (covers(loaded, instant)) shown.current = loaded
  const year = covers(shown.current, instant) ? shown.current : null

  useEffect(() => { years.want(number) }, [number])
  // While it plays, the next year is asked for in good time.
  const soon = playing && span.end - instant < 60 * DAY
  useEffect(() => { if (soon && inRange(span.end)) years.want(number + 1) }, [soon, number])

  useEffect(() => {
    dialog.current.showModal()
    const measure = () => setWide(Math.min(frame.current.clientWidth, frame.current.clientHeight))
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(frame.current)
    return () => observer.disconnect()
  }, [])

  const now = useRef({})
  now.current = { instant, years }
  useEffect(() => {
    if (!playing) return
    let request
    let before = performance.now()
    const tick = time => {
      request = requestAnimationFrame(tick)
      const next = now.current.instant + Math.min(100, time - before) / PLAY_DAY * DAY
      before = time
      if (!inRange(next)) return setPlaying(false)
      // At the turn of the year it waits for the next one.
      if (covers(now.current.years.of(dateOf(localTime(next, clock)).year), next)) setInstant(next)
    }
    request = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(request)
  }, [playing])

  const bodies = useMemo(() => year && bodiesAt(year, year.sky, instant), [year, instant])
  const [kind, value] = chosen?.split(':') || []
  const date = bodies && idealDay(bodies[0].longitude)
  const rows = bodies && readings(bodies, date, year.ayanamsha, dayOnly)
  const way = useMemo(() => year && kind === 'body' ? year.places[value].slice(0, 367) : null, [year, chosen])
  const month = kind === 'month' ? Number(value) : value === 'date' ? date?.month : null
  const path = kind === 'part' && value === 'sun' ? date && PATH_OF_MONTH[date.month] : null
  const lit = useMemo(() => ({ path, month, road: value === 'road', signs: value === 'signs' }), [path, month, value])
  // The line "Moon" lights up the constellation that it speaks of.
  const onMap = value === 'moon' && bodies ? `figure:${bodies[1].near.id}` : chosen
  const choose = useRef(null)
  choose.current ??= key => setChosen(before => before === key ? null : key)

  function describe() {
    if (kind === 'figure') return aboutFigure(year.sky.figures[value], year.sky.border)
    if (kind === 'body') return aboutBody(bodies.find(({ name }) => name === value))
    if (kind === 'month') return aboutMonth(Number(value))
    return rows.find(({ part }) => part === value)
  }
  const told = chosen && bodies ? describe() : null

  // The near map begins at the Moon.
  useLayoutEffect(() => {
    if (!near || !bodies) return
    const box = frame.current
    const at = toMap(bodies[1].place)
    box.scrollTo(wide * CLOSE * (0.5 + at.x / 584) - box.clientWidth / 2, wide * CLOSE * (0.5 + at.y / 584) - box.clientHeight / 2)
  }, [near])

  // Whole days from the chart, so that the hour stays that of the chart.
  const settled = instantOf(Math.floor(local / DAY) * DAY + (localTime(chartInstant, clock) % DAY + DAY) % DAY, clock)
  const goTo = next => { setPlaying(false); if (inRange(next)) setInstant(next) }
  const lastDay = Math.round((span.end - span.start) / DAY) - 1
  const dayNumber = Math.max(0, Math.min(lastDay, Math.floor((instant - span.start) / DAY)))
  const isMoved = Math.abs(settled - chartInstant) >= 30000
  const large = wide * (near ? CLOSE : 1)

  return (
    <dialog ref={dialog} aria-label="Babylonian sky" onClose={onClose} style={{ ...neutralPart(brightness), width: '100vw', height: '100dvh' }}
      className="m-0 p-0 max-w-none max-h-none border-0 bg-[#03070d] text-slate-100 overflow-y-auto">
      <div className="min-h-full lg:h-full flex flex-col">
        <div className="p-4 sm:p-6 pb-0 sm:pb-0 flex items-start justify-between gap-4 lg:absolute lg:inset-x-0 lg:z-10 lg:pointer-events-none">
          <div>
            <h2 className="text-[17px] sm:text-xl tracking-[0.18em] uppercase">Babylonian Sky</h2>
            <p className="mt-1 text-[12px] text-slate-200">{dateName(local)} · Stars of MUL.APIN, about 1000 BC</p>
          </div>
          <button type="button" onClick={() => dialog.current.close()} aria-label="Close" className="window-close pointer-events-auto -m-2 p-3 text-slate-200 hover:text-white">
            <svg viewBox="0 0 12 12" aria-hidden="true" className="w-4 h-4"><path d="M1 1l10 10M11 1L1 11" stroke="currentColor" strokeWidth="1.2"/></svg>
          </button>
        </div>

        <div className="flex-1 min-h-0 flex flex-col lg:grid lg:grid-cols-[14rem_minmax(0,1fr)_14rem] xl:grid-cols-[17rem_minmax(0,1fr)_19rem] lg:gap-6 px-3 sm:px-6 pt-2 lg:pt-5">
          <ul className="order-2 lg:order-1 lg:self-center lg:mt-12 w-full max-w-xl mx-auto grid grid-cols-2 lg:grid-cols-1 gap-x-3">
            {rows?.map(({ part, name, value: text, hint }) => (
              <li key={part}>
                <button type="button" aria-pressed={chosen === `part:${part}`} onClick={() => choose.current(`part:${part}`)}
                  className="w-full px-2 py-0.5 lg:py-1.5 rounded text-start hover:bg-white/5 aria-pressed:bg-white/10">
                  <span className="block text-[10px] text-slate-400">{name}</span>
                  <span className="block text-[13px] lg:text-[14px] text-slate-100">{text}</span>
                  <span className="hidden lg:block text-[11px] text-slate-400">{hint}</span>
                </button>
              </li>
            ))}
          </ul>
          <div className="order-1 lg:order-2 relative w-full max-w-[34rem] lg:max-w-none mx-auto aspect-square lg:aspect-auto lg:h-full min-h-0">
            <div ref={frame} className={'absolute inset-0 ' + (near ? 'overflow-auto' : 'overflow-hidden flex items-center justify-center')} style={{ scrollbarWidth: 'none' }}>
              {bodies && wide > 0 && <div className="shrink-0" style={{ width: large, height: large }}>
                <BabylonianMap sky={year.sky} bodies={bodies} elongation={norm(bodies[1].longitude - bodies[0].longitude)} way={way} shift={year.ayanamsha} chosen={onMap} lit={lit}
                  brightness={Math.max(0, brightness)} scale={large / 584} onChoose={choose.current} label={t`Babylonian star map for ${dateName(local)}`}/>
              </div>}
            </div>
            {(years.failed || !bodies) && <div role="status" className="absolute inset-0 flex flex-col items-center justify-center gap-3 px-6 text-center text-[12px] text-slate-200">
              {years.failed ? <>Could not load this year.<button type="button" onClick={() => years.want(number)} className="underline underline-offset-2 hover:text-white">Try again</button></> : 'Calculating…'}
            </div>}
          </div>
          <div className="order-3 lg:self-center w-full max-w-xl mx-auto px-2 py-1 min-h-[9rem] text-[12px] leading-relaxed text-slate-200">
            {told ? <div aria-live={playing ? 'off' : 'polite'}>
              <p className="text-[14px] tracking-[0.08em] text-white">{told.name}</p>
              {told.under && <p className="text-[11px] text-slate-400">{told.under}</p>}
              {told.lines.filter(Boolean).map(line => <p key={line} className="mt-1.5">{line}</p>)}
            </div> : <div className="text-slate-300">
              <p>MUL.APIN is a Babylonian book about the stars, written on two clay tablets. This is its sky, with the Sun, Moon and planets of your chart in it.</p>
              <p className="mt-2">The north pole is in the middle. Golden constellations stand on the path of the Moon, pale blue ones are the others. A dashed line means that nobody knows for certain which stars were meant.</p>
              <p className="mt-2">Choose a line of the list, or a constellation, a planet or a month on the map, to read about it.</p>
            </div>}
          </div>
        </div>

        <div className="sticky bottom-0 bg-[#03070d]/95 max-sm:bg-[#03070d] px-3 sm:px-6 pt-2 pb-3 sm:pb-4">
          <div className="mx-auto max-w-[900px]">
            <div className="time-row flex items-center gap-1 sm:gap-2">
              <button type="button" disabled={!bodies && !playing} onClick={() => { if (playing) goTo(settled); else setPlaying(true) }} aria-label={playing ? 'Stop' : 'Let the days go by'} className={ROUND + 'w-9 border border-slate-500/60'}>
                <svg viewBox="0 0 12 12" aria-hidden="true" className="w-3 h-3" fill="currentColor"><path d={playing ? 'M2 1h3v10H2zM7 1h3v10H7z' : 'M2.5 0.5l9 5.5-9 5.5z'}/></svg>
              </button>
              <Arrow back label="A year back" disabled={!inRange(moveTime(settled, 'year', -1, clock))} onClick={() => goTo(moveTime(settled, 'year', -1, clock))}/>
              <input type="range" min={0} max={lastDay} step={1} value={dayNumber} onChange={event => goTo(moveTime(settled, 'day', Number(event.target.value) - dayNumber, clock))}
                aria-label="Day of the year" aria-valuetext={dateName(local)} className="quiet-range flex-1 min-w-0" style={{ width: '100%' }}/>
              <Arrow label="A year on" disabled={!inRange(moveTime(settled, 'year', 1, clock))} onClick={() => goTo(moveTime(settled, 'year', 1, clock))}/>
              <span className="w-24 text-end text-[12px] tabular-nums whitespace-nowrap">{dateName(local)}</span>
            </div>
            <div className="mt-2 flex flex-wrap items-center justify-center gap-x-5 gap-y-1">
              <Choice name="View" options={VIEWS} value={near} onChange={setNear}/>
              <button type="button" disabled={!isMoved} onClick={() => { onPick(settled); dialog.current.close() }}
                className="py-1.5 text-[11px] text-slate-200 underline underline-offset-2 hover:text-white disabled:opacity-40">Chart for this day</button>
              <span className="text-[10px] text-slate-400">Text: <a href="https://oracc.museum.upenn.edu/cams/gkab/Q002715/html" target="_blank" rel="noreferrer" className="underline underline-offset-2 hover:text-slate-200">Oracc</a> · Stars after H. Hunger, D. Pingree and J. Steele, lines between them ours</span>
            </div>
          </div>
        </div>
      </div>
    </dialog>
  )
}

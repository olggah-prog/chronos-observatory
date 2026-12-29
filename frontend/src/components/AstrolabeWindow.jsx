import { useEffect, useMemo, useRef, useState } from 'react'
import { useYears } from '../hooks/useYears'
import { PRAGUE, TWILIGHT, hoursText, readDial } from '../utils/astrolabe'
import { neutralPart } from '../utils/brightness'
import { clockOf, dateName, dateOf } from '../utils/calendar'
import { moonPhase } from '../utils/moon'
import { ZODIAC_META } from '../utils/planets'
import { covers, norm, siderealAt, turnedAt } from '../utils/skyYear'
import { inRange, instantOf, localTime, moveTime, yearSpan } from '../utils/time'
import AstrolabeDial from './AstrolabeDial'
import Choice from './Choice'
import Switch from './Switch'
import { language, t } from '../i18n'

const [MINUTE, DAY] = [60000, 86400000]
const PLAY_DAY = { day: 45000, year: 260 } // ms for a day
const STEPS = [
  { value: 'day', label: 'Day', hint: 'The hours of the day go by' },
  { value: 'year', label: 'Year', hint: 'The days of the year go by, always at the same hour' },
]
const ZODIACS = [
  { value: 'tropical', label: 'Tropical', hint: 'As on the clock in Prague' },
  { value: 'sidereal', label: 'Sidereal', hint: 'Fagan / Bradley' },
]
const NEAR = 0.3 // degrees: a chart so near to Prague has the same dial
const ROUND = 'h-9 shrink-0 flex items-center justify-center rounded-full text-slate-100 hover:bg-white/10 disabled:opacity-40 '

function Arrow({ back, label, disabled, onClick }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} aria-label={label} title={label} className={ROUND + 'w-7'}>
      <svg viewBox="0 0 12 20" aria-hidden="true" className="w-1.5 h-2.5"><path d={back ? 'M10 2L2 10l8 8' : 'M2 2l8 8-8 8'} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/></svg>
    </button>
  )
}

const ordinal = number => language !== 'en' ? String(number) : `${number}${{ 1: 'st', 2: 'nd', 3: 'rd' }[number] || 'th'}`

// What the dial tells: { part, name, value, text }, where `text` says how to read it.
function readings(dial, shift) {
  const place = longitude => {
    const inZodiac = norm(longitude - shift)
    return `${ZODIAC_META[Math.floor(inZodiac / 30) % 12].name} ${Math.floor(inZodiac % 30)}°`
  }
  const { dayHour, height } = dial
  const phase = moonPhase(dial.elongation)
  const light = height > 0 ? 'on the blue: it is day' : height > TWILIGHT ? 'on the red: it is dawn or dusk' : 'on the black: it is night'
  return [
    { part: 'sun', name: 'Time by the Sun', value: hoursText(dial.sunHour), text: t`The golden hand on the Roman numerals, twice twelve hours. At the upper XII the Sun is highest. Now it stands ${light}.` },
    { part: 'czech', name: 'Old Czech time', value: dial.czechHour === null ? 'No sunset' : hoursText(dial.czechHour), text: 'The golden hand on the outer ring counts the hours since sunset, as Prague did in the Middle Ages. The ring turns through the year to keep 24 at the sunset.' },
    { part: 'day', name: 'Unequal hour', value: dayHour ? t`${ordinal(dayHour.number)} of the ${dayHour.isDay ? 'day' : 'night'}` : 'No sunrise or sunset', text: 'From sunrise to sunset there are always twelve hours, long in summer and short in winter. The Sun shows them among the curved lines. These are the hours of the planets in astrology.' },
    { part: 'star', name: 'Star time', value: hoursText(dial.starHour), text: 'The little star goes with the point of the spring equinox. The time by the stars is what has passed since it was at the top.' },
    { part: 'ascendant', name: 'Ascendant', value: place(dial.ascendant), text: 'Where the ring of the zodiac crosses the horizon on the left, a sign is rising. On the right the opposite sign sets.' },
    { part: 'sign', name: 'Sun', value: place(dial.sun.longitude), text: 'The Sun goes around the ring of the zodiac once a year. In summer it is far from the middle and its way over the blue is long, in winter it is near and the way is short.' },
    { part: 'moon', name: 'Moon', value: `${place(dial.moon.longitude)}, ${phase.name.toLowerCase()}`, text: t`${phase.percent}% of it is lit. Its hand meets that of the Sun at the new moon and is opposite at the full moon. Only when the Moon is on the edge of the ring then, there is an eclipse.` },
  ]
}

/**
 * The dial of the Prague astronomical clock, set for the chart. It opens at `instant`, the moment of the chart, for its
 * `place` ({ name, latitude, longitude }), and does not move the chart until `onPick(instant)`.
 * `load(from)` gets the year that begins at that instant, see chinese_sky.py.
 */
export default function AstrolabeWindow({ instant: chartInstant, place: chartPlace, clock: chartClock, brightness, load, onPick, onClose }) {
  const dialog = useRef(null)
  const [instant, setInstant] = useState(chartInstant)
  const [step, setStep] = useState('day')
  const [playing, setPlaying] = useState(false)
  const [hourOf, setHourOf] = useState(null) // while the days go by, the instant whose hour is kept
  const [inPrague, setInPrague] = useState(false)
  const [zodiac, setZodiac] = useState('tropical')
  const [withPlanets, setWithPlanets] = useState(false)
  const [chosen, setChosen] = useState(null)
  const years = useYears(load, chartClock)

  const isPrague = Math.hypot(chartPlace.latitude - PRAGUE.latitude, chartPlace.longitude - PRAGUE.longitude) < NEAR
  const place = inPrague ? PRAGUE : chartPlace
  const clock = inPrague ? PRAGUE : chartClock
  const number = dateOf(localTime(instant, chartClock)).year
  const span = yearSpan(number, chartClock)
  const loaded = years.of(number)
  const shown = useRef(null)
  if (covers(loaded, instant)) shown.current = loaded
  const year = covers(shown.current, instant) ? shown.current : null

  useEffect(() => { years.want(number) }, [number])
  // While it plays, the next year is asked for in good time.
  const soon = playing && span.end - instant < (step === 'year' ? 60 : 1) * DAY
  useEffect(() => { if (soon && inRange(span.end)) years.want(number + 1) }, [soon, number])
  useEffect(() => { dialog.current.showModal() }, [])

  const now = useRef({})
  now.current = { instant, years }
  useEffect(() => {
    if (!playing) return
    let request
    let before = performance.now()
    const tick = time => {
      request = requestAnimationFrame(tick)
      const next = now.current.instant + Math.min(100, time - before) / PLAY_DAY[step] * DAY
      before = time
      if (!inRange(next)) return stop()
      // At the turn of the year it waits for the next one.
      if (covers(now.current.years.of(dateOf(localTime(next, chartClock)).year), next)) setInstant(next)
    }
    request = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(request)
  }, [playing, step])

  // Whole days from where it began to play, so that the hour stays.
  const settled = hourOf === null ? instant : hourOf + Math.round((instant - hourOf) / DAY) * DAY

  function stop() {
    setPlaying(false)
    setHourOf(null)
  }

  function goTo(value) {
    stop()
    if (inRange(value)) setInstant(value)
  }

  function play() {
    if (playing) return goTo(settled)
    setHourOf(step === 'year' ? instant : null)
    setPlaying(true)
  }

  const shift = year && zodiac === 'sidereal' ? year.ayanamsha : 0
  const dial = useMemo(() => {
    if (!year) return null
    const sidereal = hourOf === null ? turnedAt(year, instant, place.longitude) : siderealAt(year, instant, hourOf, place.longitude)
    return readDial(year, instant, sidereal, place.latitude)
  }, [year, instant, hourOf, place])
  const rows = dial && readings(dial, shift)
  const told = rows?.find(row => row.part === chosen)

  const local = localTime(instant, clock)
  const time = clockOf(localTime(hourOf ?? instant, clock))
  const name = place.name.split(',')[0]
  const midnight = shiftBy => instantOf(Math.floor(local / DAY) * DAY + shiftBy * DAY, clock)
  const [start, end] = step === 'day' ? [midnight(0), midnight(1)] : [span.start, span.end]
  const lastDay = Math.round((span.end - span.start) / DAY) - 1
  const dayNumber = Math.max(0, Math.min(lastDay, Math.floor((settled - span.start) / DAY)))
  const slider = step === 'day'
    ? { max: end - start - MINUTE, step: MINUTE, value: Math.max(0, Math.min(end - start - MINUTE, instant - start)), onChange: event => goTo(start + Number(event.target.value)), 'aria-label': 'Time of the day', 'aria-valuetext': time }
    : { max: lastDay, step: 1, value: dayNumber, onChange: event => goTo(settled + (Number(event.target.value) - dayNumber) * DAY), 'aria-label': 'Day of the year', 'aria-valuetext': dateName(local) }
  const move = count => moveTime(settled, step, count, clock)
  const isMoved = Math.abs(instant - chartInstant) >= 30000

  return (
    <dialog ref={dialog} aria-label="Prague astrolabe" onClose={onClose} style={{ ...neutralPart(brightness), width: '100vw', height: '100dvh' }}
      className="m-0 p-0 max-w-none max-h-none border-0 bg-[#03070d] text-slate-100 overflow-y-auto">
      <div className="min-h-full lg:h-full flex flex-col">
        <div className="p-4 sm:p-6 pb-0 sm:pb-0 flex items-start justify-between gap-4 lg:absolute lg:inset-x-0 lg:pointer-events-none">
          <div>
            <h2 className="text-[17px] sm:text-xl tracking-[0.18em] uppercase">Prague Astrolabe</h2>
            <p className="mt-1 text-[12px] text-slate-200">{dateName(local)} · {time} · {name} · {zodiac === 'tropical' ? 'Tropical' : 'Sidereal'}</p>
          </div>
          <button type="button" onClick={() => dialog.current.close()} aria-label="Close" className="window-close pointer-events-auto -m-2 p-3 text-slate-200 hover:text-white">
            <svg viewBox="0 0 12 12" aria-hidden="true" className="w-4 h-4"><path d="M1 1l10 10M11 1L1 11" stroke="currentColor" strokeWidth="1.2"/></svg>
          </button>
        </div>

        <div className="flex-1 min-h-0 flex flex-col lg:grid lg:grid-cols-[14rem_minmax(0,1fr)_14rem] xl:grid-cols-[19rem_minmax(0,1fr)_19rem] lg:gap-6 px-3 sm:px-6 pt-2 lg:pt-5">
          <div className="order-2 lg:order-1 lg:self-center w-full max-w-xl mx-auto">
            {rows && <ul className="grid grid-cols-2 lg:grid-cols-1 gap-x-3">
              {rows.map(({ part, name: title, value }) => (
                <li key={part} className="last:col-span-2 lg:last:col-span-1">
                  <button type="button" aria-pressed={chosen === part} onClick={() => setChosen(chosen === part ? null : part)}
                    className="w-full px-2 py-0.5 lg:py-2 rounded text-start hover:bg-white/5 aria-pressed:bg-white/10">
                    <span className="block text-[10px] text-slate-400">{title}</span>
                    <span className="block text-[13px] lg:text-[15px] tabular-nums text-slate-100">{value}</span>
                  </button>
                </li>
              ))}
            </ul>}
          </div>
          <div className="order-1 lg:order-2 relative w-full max-w-[34rem] lg:max-w-none mx-auto aspect-square lg:aspect-auto lg:h-full min-h-0">
            {dial && <AstrolabeDial dial={dial} latitude={place.latitude} obliquity={year.obliquity} shift={shift} chosen={chosen} withPlanets={withPlanets} brightness={Math.max(0, brightness)} onChoose={part => setChosen(part === chosen ? null : part)}
              label={t`Astronomical dial for ${name}, ${dateName(local)}, ${time}`}/>}
            {(years.failed || !dial) && <div role="status" className="absolute inset-0 flex flex-col items-center justify-center gap-3 px-6 text-center text-[12px] text-slate-200">
              {years.failed ? <>Could not load this year.<button type="button" onClick={() => years.want(number)} className="underline underline-offset-2 hover:text-white">Try again</button></> : 'Calculating…'}
            </div>}
          </div>
          <div className="order-3 lg:self-center w-full max-w-xl mx-auto px-2 py-1 min-h-[5.5rem]">
            {told ? <div aria-live={playing ? 'off' : 'polite'}>
              <p className="text-[14px] tracking-[0.08em] text-white">{told.name}</p>
              <p className="mt-1 text-[12px] leading-relaxed text-slate-200">{told.text}</p>
            </div> : <p className="text-[12px] leading-relaxed text-slate-400">Choose a line or a part of the dial to see how it is read.</p>}
          </div>
        </div>

        <div className="sticky bottom-0 bg-[#03070d]/95 max-sm:bg-[#03070d] px-3 sm:px-6 pt-2 pb-3 sm:pb-4">
          <div className="mx-auto max-w-[900px]">
            <div className="time-row flex items-center gap-1 sm:gap-2">
              <button type="button" disabled={!dial} onClick={play} aria-label={playing ? 'Stop' : 'Let time go by'} className={ROUND + 'w-9 border border-slate-500/60'}>
                <svg viewBox="0 0 12 12" aria-hidden="true" className="w-3 h-3" fill="currentColor"><path d={playing ? 'M2 1h3v10H2zM7 1h3v10H7z' : 'M2.5 0.5l9 5.5-9 5.5z'}/></svg>
              </button>
              <Arrow back label={t`A ${step} back`} disabled={!inRange(move(-1))} onClick={() => goTo(move(-1))}/>
              <input type="range" min={0} {...slider} className="quiet-range flex-1 min-w-0" style={{ width: '100%' }}/>
              <Arrow label={t`A ${step} on`} disabled={!inRange(move(1))} onClick={() => goTo(move(1))}/>
              <span className="w-24 text-end text-[12px] tabular-nums whitespace-nowrap">{step === 'day' ? time : dateName(local)}</span>
            </div>
            <div className="mt-2 flex flex-wrap items-center justify-center gap-x-5 gap-y-1">
              <Choice name="What goes by" options={STEPS} value={step} onChange={next => { goTo(settled); setStep(next) }}/>
              {!isPrague && <Choice name="Place of the dial" options={[{ value: false, label: chartPlace.name.split(',')[0], hint: 'The dial made for the place of the chart' }, { value: true, label: 'Prague', hint: 'As the clock in Prague shows it' }]} value={inPrague} onChange={setInPrague}/>}
              <Choice name="Zodiac" options={ZODIACS} value={zodiac} onChange={setZodiac}/>
              <Switch on={withPlanets} onChange={setWithPlanets}>Planets</Switch>
              <button type="button" disabled={!isMoved} onClick={() => { onPick(Math.round(settled / MINUTE) * MINUTE); dialog.current.close() }}
                className="py-1.5 text-[11px] text-slate-200 underline underline-offset-2 hover:text-white disabled:opacity-40">Chart for this moment</button>
            </div>
          </div>
        </div>
      </div>
    </dialog>
  )
}

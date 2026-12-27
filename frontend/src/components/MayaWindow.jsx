import { useEffect, useMemo, useRef, useState } from 'react'
import { neutralPart } from '../utils/brightness'
import { dateName } from '../utils/calendar'
import { DAY_SIGNS, HAAB, PERIODS, ROUND, SACRED, countName, haabDay, haabName, longCount, mayaDay, midnightOfDay, sacredDay, sacredName, sacredPlace } from '../utils/maya'
import { inRange, instantOf, localTime } from '../utils/time'
import { CODEX, CODEX_DAYS, codexPlace, elongation, venusCycle } from '../utils/venusCycle'
import Choice from './Choice'
import { MayaCount, MayaVenus, MayaWheels } from './MayaPictures'

const DAY = 86400000
const VIEWS = [
  { value: 'wheels', label: 'Wheels', hint: 'The sacred days and the year' },
  { value: 'count', label: 'Long Count', hint: 'All days since the beginning' },
  { value: 'venus', label: 'Venus', hint: 'The table of the Dresden Codex' },
]
const STEPS = [
  { value: 'day', label: 'Days', hint: 'Day after day' },
  { value: 'year', label: 'Years', hint: 'Always the same day of the 365' },
]
const VIEW_OF = { number: 'wheels', sign: 'wheels', haab: 'wheels', round: 'wheels', count: 'count', venus: 'venus' }
// How long a step takes when time goes by, in ms.
const PACE = { wheels: { day: 1100, year: 1700 }, count: { day: 260, year: 700 }, venus: { day: 60, year: 900 } }
const STEP_TIME = 420 // for one step by the arrows
const LENGTH = { day: 1, year: HAAB }
const GLARE = 8 // degrees from the Sun within which Venus is not seen, about
const ROUND_BUTTON = 'h-9 shrink-0 flex items-center justify-center rounded-full text-slate-100 hover:bg-white/10 disabled:opacity-40 '

function Arrow({ back, label, disabled, onClick }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} aria-label={label} title={label} className={ROUND_BUTTON + 'w-7'}>
      <svg viewBox="0 0 12 20" aria-hidden="true" className="w-1.5 h-2.5"><path d={back ? 'M10 2L2 10l8 8' : 'M2 2l8 8-8 8'} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/></svg>
    </button>
  )
}

// It rests on each day for a while and then goes over to the next.
function eased(part) {
  const moving = Math.max(0, (Math.abs(part) - 0.45) / 0.55)
  return Math.sign(part) * moving * moving * (3 - 2 * moving)
}

const modulo = (value, by) => ((value % by) + by) % by
const dayName = day => dateName(midnightOfDay(day))

function venusWords(degrees) {
  if (Math.abs(degrees) < GLARE) return 'Hidden by the Sun'
  return `${degrees < 0 ? 'Morning' : 'Evening'} star, ${Math.round(Math.abs(degrees))}°`
}

// What the calendar tells for a day: { part, name, value, hint, text }; `hint` says what it is, and `text` how to read it.
function readings(day, venus) {
  const { number, sign } = sacredDay(day)
  const { name, kiche, sense, born } = DAY_SIGNS[sign]
  const haab = haabDay(day)
  const [baktun, katun, tun, winal, kin] = longCount(day)
  const { place, cycle, degrees, rising } = venus
  const part = CODEX[place.part]
  return [
    {
      part: 'number', name: 'Number of the day', value: `${number} of 13`, hint: 'The small wheel',
      text: `The days are counted from 1 to 13, and then from 1 again. A dot is one and a bar is five, so 13 is two bars and three dots. The numbers of the sacred days are red here because they are red in the old Maya books.`,
    },
    {
      part: 'sign', name: 'Sign of the day', value: name, hint: 'The ring of 20 signs',
      text: `The K'iche' Maya of Guatemala call this day ${kiche}: ${sense}. Their day keepers say of people born on it: ${born}. With the number the day is ${sacredName(day)}. The number and the sign meet again only after ${SACRED} days, 13 times 20. This is the sacred calendar, by which days were chosen and children named, and it is still counted in Guatemala today.`,
    },
    {
      part: 'haab', name: 'Day of the year', value: haabName(day), hint: 'The great wheel of 365 days',
      text: `The year has 18 months of 20 days, and 5 days more, called Wayeb, that were held to be unlucky. ${haab.month === 18 ? 'This is one of them. ' : ''}The days of a month begin with 0, ${haab.number ? 'the day on which the month takes its seat' : 'and this is such a day: the month takes its seat'}. There is no leap day, so the year slowly moves away from the seasons, by a day in four years.`,
    },
    {
      part: 'round', name: 'Both together', value: `${sacredName(day)} ${haabName(day)}`, hint: 'Comes back once in 52 years',
      text: `The two calendars turn together like cogwheels. The same pair of days comes back after 52 years of 365 days. For this day that was ${dayName(day - ROUND)}, and will be ${dayName(day + ROUND)}. For most people this was the full date. A longer count was needed only for longer times.`,
    },
    {
      part: 'count', name: 'Long Count', value: countName(day), hint: 'All days since the beginning',
      text: `${baktun} b'ak'tuns, ${katun} k'atuns, ${tun} tuns, ${winal} winals and ${kin} k'ins. ${day > 0 ? `Together they are ${day.toLocaleString('en-US')} days since ${dayName(0)}, when for the Maya this world began.` : day ? `This day is before ${dayName(0)}, when for the Maya this world began, so it still belongs to the world before.` : 'On this day, for the Maya, this world began.'} Each wheel moves on by one when the next one outside it has gone round: ${PERIODS.slice().reverse().map(period => `a ${period.name.toLowerCase()} is ${period.text}`).join('; ')}. How the count fits our calendar is known from old records and from the carbon in carved wood; a doubt of two days remains (this is the GMT correlation, 584283).`,
    },
    {
      part: 'venus', name: 'Venus', value: venusWords(degrees), hint: `Day ${place.day} of ${CODEX_DAYS} in the codex`,
      text: `The Dresden Codex, a Maya book, counts ${CODEX_DAYS} days from one first rising of Venus before the Sun to the next. By the book this is day ${place.inPart} of ${part.days}: ${part.name.toLowerCase()}. The inner line is the real Venus: the farther it is from the middle, the farther Venus is from the Sun in the sky, now ${Math.round(Math.abs(degrees))}°. This cycle began about ${dayName(rising)}, on the day ${sacredName(rising)}, and has ${Math.round((cycle.end - cycle.start) / DAY)} days. The first rising was feared: in the book Venus throws spears at its victims.`,
    },
  ]
}

const INTRODUCTIONS = {
  wheels: ['The Maya had two calendars that turn together. The small wheel has 13 numbers and the ring has 20 signs: together they name the sacred day. The great wheel on the right is the year of 365 days.', 'Where the wheels touch, in the light strip, is the day. Choose a line of the list, or a wheel, to see what it means.'],
  count: ['This is how the Maya wrote dates on their stones: five numbers, from the largest time to the single days. Read them downwards from the middle in the light cells.', 'A dot is one, a bar is five, and a shell is nought. The days are on the outermost wheel.'],
  venus: ['Outside are the days of Venus from a Maya book, the Dresden Codex. Inside is the real Venus, the white dot, with the Sun in the middle. A turn takes about 584 days.', 'On the right Venus is the morning star, on the left the evening star. Near the Sun it cannot be seen.'],
}

/** The calendar of the Maya, set for the day of the chart. It opens at `instant` and does not move the chart until `onPick(instant)`. */
export default function MayaWindow({ instant: chartInstant, clock, brightness, onPick, onClose }) {
  const dialog = useRef(null)
  const chartLocal = localTime(chartInstant, clock)
  const chartDay = mayaDay(chartLocal)
  const hour = modulo(chartLocal, DAY)
  const [{ day, part }, setTime] = useState({ day: chartDay, part: 0 }) // `part` of the step to the next day, below 0 when it goes back
  const [run, setRun] = useState(null) // { sign, endless } while the wheels turn
  const [view, setView] = useState('wheels')
  const [step, setStep] = useState('day')
  const [chosen, setChosen] = useState(null)

  const instantOfDay = value => instantOf(midnightOfDay(value) + hour, clock)
  const isThere = value => inRange(instantOfDay(value))
  const playing = Boolean(run?.endless)
  const length = LENGTH[step]

  useEffect(() => { dialog.current.showModal() }, [])

  const now = useRef(day)
  now.current = day
  useEffect(() => {
    if (!run) return
    let request
    let before = performance.now()
    let done = 0
    let current = now.current
    const time = run.endless ? PACE[view][step] : STEP_TIME
    const tick = moment => {
      done += Math.min(100, moment - before) / time
      before = moment
      while (done >= 1) {
        done -= 1
        current += run.sign * length
        if (!run.endless || !isThere(current + run.sign * length)) {
          setTime({ day: current, part: 0 })
          setRun(null)
          return
        }
      }
      setTime({ day: current, part: run.sign * done })
      request = requestAnimationFrame(tick)
    }
    request = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(request)
  }, [run, view, step])

  const goTo = value => { setRun(null); if (isThere(value)) setTime({ day: value, part: 0 }) }
  const move = sign => {
    const isStill = view === 'venus' || run || window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (isStill) goTo(day + sign * length)
    else setRun({ sign })
  }
  // Only what goes by in single days is seen to move between them.
  const moved = view === 'wheels' ? run?.endless ? eased(part) : part * part * Math.sign(part) * (3 - 2 * Math.abs(part)) : step === 'day' ? eased(part) : 0
  // In a year of 365 days the great wheel comes round to the same place.
  const turn = step === 'year' ? { number: moved, sign: 5 * moved, haab: 0 } : { number: moved, sign: moved, haab: moved }

  const instant = instantOfDay(day)
  const cycle = useMemo(() => venusCycle(instant), [Math.floor(instant / DAY)])
  const way = useMemo(() => Array.from({ length: CODEX_DAYS / 2 + 1 }, (_, i) => i / CODEX_DAYS * 2).map(at => ({ part: at, degrees: elongation(cycle.start + (cycle.end - cycle.start) * at) })), [cycle.start])
  const place = codexPlace(cycle, instant)
  const degrees = elongation(instant)
  const spot = { part: (instant - cycle.start) / (cycle.end - cycle.start), degrees }
  const rows = readings(day, { place, cycle, degrees, rising: mayaDay(localTime(cycle.start, clock)) })
  const told = rows.find(row => row.part === chosen)

  function choose(next) {
    const same = next === chosen
    setChosen(same ? null : next)
    if (!same) setView(VIEW_OF[next])
  }
  function show(next) {
    setRun(null)
    setTime({ day, part: 0 })
    setView(next)
    if (chosen && VIEW_OF[chosen] !== next) setChosen(null)
  }

  const cycleDay = Math.floor((instant - cycle.start) / DAY)
  const [last, value, sliderName] = step === 'year'
    ? [51, Math.floor(modulo(day + 348, ROUND) / HAAB), 'Year of the 52']
    : view === 'venus' ? [Math.ceil((cycle.end - cycle.start) / DAY) - 1, cycleDay, 'Day of the cycle of Venus'] : [SACRED - 1, sacredPlace(day), 'Day of the 260']
  const label = `${dayName(day)}: ${countName(day)}, ${sacredName(day)} ${haabName(day)}`

  return (
    <dialog ref={dialog} aria-label="Maya calendar" onClose={onClose} style={{ ...neutralPart(brightness), width: '100vw', height: '100dvh' }}
      className="m-0 p-0 max-w-none max-h-none border-0 bg-[#03070d] text-slate-100 overflow-y-auto">
      <div className="min-h-full lg:h-full flex flex-col">
        <div className="p-4 sm:p-6 pb-0 sm:pb-0 flex items-start justify-between gap-4 lg:absolute lg:inset-x-0 lg:pointer-events-none">
          <div>
            <h2 className="text-[17px] sm:text-xl tracking-[0.18em] uppercase">Maya Calendar</h2>
            <p className="mt-1 text-[12px] text-slate-200">{dayName(day)}</p>
          </div>
          <button type="button" onClick={() => dialog.current.close()} aria-label="Close" className="pointer-events-auto -m-2 p-3 text-slate-200 hover:text-white">
            <svg viewBox="0 0 12 12" aria-hidden="true" className="w-4 h-4"><path d="M1 1l10 10M11 1L1 11" stroke="currentColor" strokeWidth="1.2"/></svg>
          </button>
        </div>

        <div className="flex-1 min-h-0 flex flex-col lg:grid lg:grid-cols-[13rem_minmax(0,1fr)_14rem] xl:grid-cols-[15rem_minmax(0,1fr)_17rem] lg:gap-6 px-3 sm:px-6 pt-2 lg:pt-5">
          <ul className="order-2 lg:order-1 lg:self-center lg:mt-12 w-full max-w-xl mx-auto grid grid-cols-2 lg:grid-cols-1 gap-x-3">
            {rows.map(({ part: name, name: title, value: text, hint }) => (
              <li key={name}>
                <button type="button" aria-pressed={chosen === name} onClick={() => choose(name)}
                  className="w-full h-full px-2 py-0.5 lg:py-1.5 rounded text-left hover:bg-white/5 aria-pressed:bg-white/10">
                  <span className="block text-[10px] text-slate-400">{title}</span>
                  <span className="block text-[13px] lg:text-[14px] tabular-nums text-slate-100">{text}</span>
                  <span className="hidden lg:block text-[11px] text-slate-400">{hint}</span>
                </button>
              </li>
            ))}
          </ul>
          <div className={'order-1 lg:order-2 relative w-full mx-auto lg:max-w-none lg:aspect-auto lg:h-full min-h-0 ' + (view === 'wheels' ? 'max-w-[44rem] aspect-[478/328]' : 'max-w-[34rem] aspect-square')}>
            {view === 'wheels' && <MayaWheels day={day} turn={turn} chosen={chosen} onChoose={choose} label={label}/>}
            {view === 'count' && <MayaCount day={day} turn={turn.number} label={label}/>}
            {view === 'venus' && <MayaVenus way={way} now={spot} part={place.part} label={label}/>}
          </div>
          <div className="order-3 lg:self-center w-full max-w-xl mx-auto px-2 py-1 min-h-[7rem]">
            {told ? <div aria-live={playing ? 'off' : 'polite'}>
              <p className="text-[14px] tracking-[0.08em] text-white">{told.name}</p>
              <p className="mt-1 text-[12px] leading-relaxed text-slate-200">{told.text}</p>
            </div> : <div className="text-[12px] leading-relaxed text-slate-300">
              {INTRODUCTIONS[view].map(text => <p key={text} className="mt-2 first:mt-0">{text}</p>)}
            </div>}
          </div>
        </div>

        <div className="sticky bottom-0 bg-[#03070d] px-3 sm:px-6 pt-2 pb-3 sm:pb-4">
          <div className="mx-auto max-w-[900px]">
            <div className="flex items-center gap-1 sm:gap-2">
              <button type="button" disabled={!playing && !isThere(day + length)} onClick={() => { if (playing) goTo(day); else { setTime({ day, part: 0 }); setRun({ sign: 1, endless: true }) } }} aria-label={playing ? 'Stop' : 'Let time go by'} className={ROUND_BUTTON + 'w-9 border border-slate-500/60'}>
                <svg viewBox="0 0 12 12" aria-hidden="true" className="w-3 h-3" fill="currentColor"><path d={playing ? 'M2 1h3v10H2zM7 1h3v10H7z' : 'M2.5 0.5l9 5.5-9 5.5z'}/></svg>
              </button>
              <Arrow back label={`A ${step} back`} disabled={!isThere(day - length)} onClick={() => move(-1)}/>
              <input type="range" min={0} max={last} step={1} value={Math.max(0, Math.min(last, value))} onChange={event => goTo(day + (Number(event.target.value) - value) * length)}
                aria-label={sliderName} aria-valuetext={label} className="quiet-range flex-1 min-w-0" style={{ width: '100%' }}/>
              <Arrow label={`A ${step} on`} disabled={!isThere(day + length)} onClick={() => move(1)}/>
              <span className="w-24 text-right text-[12px] tabular-nums whitespace-nowrap">{dayName(day)}</span>
            </div>
            <div className="mt-2 flex flex-wrap items-center justify-center gap-x-5 gap-y-1">
              <Choice name="View" options={VIEWS} value={view} onChange={show}/>
              <Choice name="What goes by" options={STEPS} value={step} onChange={next => { goTo(day); setStep(next) }}/>
              <button type="button" disabled={day === chartDay} onClick={() => { onPick(instant); dialog.current.close() }}
                className="py-1.5 text-[11px] text-slate-200 underline underline-offset-2 hover:text-white disabled:opacity-40">Chart for this day</button>
              <span className="text-[10px] text-slate-400">Signs: <a href="/licenses/maya-font.txt" target="_blank" rel="noreferrer" className="underline underline-offset-2 hover:text-slate-200">Maya font</a> by George Douros · Meanings of the days: <a href="https://maya.nmai.si.edu/sites/default/files/resources/The%20Meaning%20of%20the%20Days%20in%20the%20Maya%20Sacred%20Calendar.pdf" target="_blank" rel="noreferrer" className="underline underline-offset-2 hover:text-slate-200">Komon Tohil</a></span>
            </div>
          </div>
        </div>
      </div>
    </dialog>
  )
}

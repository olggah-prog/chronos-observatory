import { useEffect, useMemo, useRef, useState } from 'react'
import { useYears } from '../hooks/useYears'
import { neutralPart } from '../utils/brightness'
import { clockOf, dateName, dateOf, midnightOf, monthName, yearName } from '../utils/calendar'
import { DAYS, DISC_YEARS, FEAST_OF, SLOTS, SYLLABLES, discNewMoons, discStart, elongationAt, letterOf, nearestNewMoon, positionAt, romanDate, slotOf, sundayLetter, sunLongitude, trueNewMoon, yearNumbers } from '../utils/gdanskClock'
import { RADIUS, discContents, discView, drawDisc, drawPlate, partAt } from '../utils/gdanskPainter'
import { moonPhase } from '../utils/moon'
import { ZODIAC_META } from '../utils/planets'
import { covers, norm } from '../utils/skyYear'
import { inRange, instantOf, localTime, moveTime, yearSpan } from '../utils/time'
import Choice from './Choice'

const DAY = 86400000
const PLAY_DAY = 260 // ms for a day
const PLAY_YEAR = 1100 // ms for a year, when the years go by
const STEPS = [
  { value: 'day', label: 'Days', hint: 'The large disc turns by a day' },
  { value: 'year', label: 'Years', hint: 'The small disc turns by a year' },
]
const VIEWS = [
  { value: false, label: 'Whole', hint: 'The whole disc' },
  { value: true, label: 'Close', hint: 'Near the pointer, to read what is written' },
]
const ZODIACS = [
  { value: 'tropical', label: 'Tropical', hint: 'As on the clock in Gdańsk' },
  { value: 'sidereal', label: 'Sidereal', hint: 'Fagan / Bradley' },
]
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const ALL = Array.from({ length: SLOTS }, (_, i) => i)
const ROUND = 'h-9 shrink-0 flex items-center justify-center rounded-full text-slate-100 hover:bg-white/10 disabled:opacity-40 '

function Arrow({ back, label, disabled, onClick }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} aria-label={label} title={label} className={ROUND + 'w-7'}>
      <svg viewBox="0 0 12 20" aria-hidden="true" className="w-1.5 h-2.5"><path d={back ? 'M10 2L2 10l8 8' : 'M2 2l8 8-8 8'} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/></svg>
    </button>
  )
}

const shortDate = local => dateName(local).split(' ').slice(0, 2).join(' ')

// What the disc tells for a day: { part, name, value, text }, where `text` says how to read it.
function readings({ local, slot, numbers, moon, trueMoon, clock, longitude, elongation }) {
  const letter = letterOf(slot)
  const sunday = sundayLetter(local)
  const weekday = WEEKDAYS[(((Math.floor(local / DAY) + 4) % 7) + 7) % 7]
  const syllable = SYLLABLES[slot]
  const feast = FEAST_OF[slot]
  const { easter } = numbers
  const easterText = easter && `${easter.day} ${monthName(easter.month)}`
  const isEaster = easter && slotOf(easter) === slot
  const rows = [
    { part: 'letter', name: 'Letter of the day', value: `${letter}, ${weekday}`, text: `The days have the letters A to G in turn, the same in every year. Sundays now have the letter ${sunday}, so every golden ${sunday} on the edge is a Sunday.` },
    { part: 'roman', name: 'Roman date', value: romanDate(DAYS[slot]).text, text: 'The Romans counted the days that were left until the Kalends (K, the 1st), the Nones (N, the 5th or 7th) and the Ides (I, the 13th or 15th), and took in both ends. The names of the months are our addition.' },
    { part: 'verse', name: 'Syllable of the verse', value: syllable.text, line: syllable, text: `A verse with a syllable for every day, two lines a month, by which people learnt the feasts. ${feast ? `This syllable is in a word for a feast: ${feast}.` : 'This syllable only fills the line.'}` },
    {
      part: 'moon', name: 'New moon', value: `${shortDate(moon.noon)}, ${moon.hours} h ${moon.minutes} min past noon`,
      text: `Four rings for four times 19 years. A row has the golden number of a year, then the hour and minute of the new moon, counted from noon. Those of ${yearName(numbers.year)} are lit. The disc reckons with an even Moon; `
        + (trueMoon ? `the true new moon is on ${shortDate(localTime(trueMoon, clock))} at ${clockOf(localTime(trueMoon, clock))}, and the disc says ${shortDate(localTime(moon.instant, clock))} at ${clockOf(localTime(moon.instant, clock))} on the same clock.` : 'the true one can be half a day away.'),
    },
    { part: 'feast', name: 'Feast', value: isEaster ? 'Easter' : feast || '–', text: `The fixed feasts that the verse stands for. Easter moves, and is found with the golden number and the letter of Sundays${easter ? `: in ${numbers.year} it is on ${easterText}` : ''}. The disc in Gdańsk has more saints, which we could not read from its pictures.` },
  ]
  if (longitude !== null) {
    rows.push({ part: 'sun', name: 'Sun', value: `${ZODIAC_META[Math.floor(longitude / 30) % 12].name} ${Math.floor(longitude % 30)}°`, text: 'Where the Sun stands in the zodiac on each day. It goes on by about a degree a day, so one turn of the disc is its way through all the signs.' })
  }
  rows.push({ part: 'year', name: 'Year', value: `${yearName(numbers.year)}, golden number ${numbers.golden}`, text: `The small disc turns once a year. Year ${numbers.solar} of the 28 after which the days of the week come back (the white ray), letter ${numbers.letters} for Sundays, year ${numbers.golden} of the 19 after which the new moons come back (the white dot), and year ${numbers.indiction} of the 15 of the Roman tax.` })
  if (elongation !== null) {
    const phase = moonPhase(elongation)
    rows.push({ part: 'phase', name: 'Moon', value: `${phase.name}, ${phase.percent}%`, text: 'In Gdańsk the Virgin Mary stands here on the crescent Moon, with rays around her. In this drawing it is the Moon as it looks on the day.' })
  }
  return rows
}

/**
 * The calendar disc of the astronomical clock in Gdansk, set for the day of the chart. It opens at `instant` and does not move
 * the chart until `onPick(instant)`. `load(from)` gets the year that begins at that instant, see chinese_sky.py.
 */
export default function GdanskClockWindow({ instant: chartInstant, clock, brightness, load, onPick, onClose }) {
  const dialog = useRef(null)
  const frame = useRef(null)
  const canvas = useRef(null)
  const picture = useRef(null) // the whole disc, drawn once for a year and then only turned
  const [size, setSize] = useState(null)
  const [instant, setInstant] = useState(chartInstant)
  const [step, setStep] = useState('day')
  const [playing, setPlaying] = useState(false)
  const [near, setNear] = useState(false)
  const [zodiac, setZodiac] = useState('tropical')
  const [chosen, setChosen] = useState(null)
  const years = useYears(load, clock)

  const local = localTime(instant, clock)
  const number = dateOf(local).year
  const span = yearSpan(number, clock)
  const loaded = years.of(number)
  const year = covers(loaded, instant) ? loaded : null

  useEffect(() => { years.want(number) }, [number])
  // While it plays, the next years are asked for in good time.
  const soon = playing && (step === 'year' || span.end - instant < 60 * DAY)
  useEffect(() => {
    if (!soon) return
    for (const next of step === 'year' ? [1, 2] : [1]) if (inRange(yearSpan(number + next, clock).start)) years.want(number + next)
  }, [soon, number, step])

  useEffect(() => {
    dialog.current.showModal()
    const measure = () => {
      const box = frame.current.getBoundingClientRect()
      setSize({ width: Math.round(box.width), tall: Math.round(box.height) })
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(frame.current)
    return () => observer.disconnect()
  }, [])

  const now = useRef({})
  now.current = { instant, years }
  useEffect(() => {
    if (!playing) return
    const isLoaded = next => covers(now.current.years.of(dateOf(localTime(next, clock)).year), next)
    const goOn = next => {
      if (!inRange(next)) setPlaying(false)
      else if (isLoaded(next)) setInstant(next) // else it waits for the year
    }
    if (step === 'year') {
      const timer = setInterval(() => goOn(moveTime(now.current.instant, 'year', 1, clock)), PLAY_YEAR)
      return () => clearInterval(timer)
    }
    let request
    let before = performance.now()
    const tick = time => {
      request = requestAnimationFrame(tick)
      const passed = Math.min(100, time - before)
      before = time
      goOn(now.current.instant + passed / PLAY_DAY * DAY)
    }
    request = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(request)
  }, [playing, step])

  const start = discStart(number)
  const moons = useMemo(() => discNewMoons(start), [start])
  const shift = year && zodiac === 'sidereal' ? year.ayanamsha : 0
  const contents = useMemo(() => {
    const noons = year && DAYS.map(({ month, day }) => instantOf(midnightOf(number, month, day) + DAY / 2, clock))
    return discContents({ start, moons, numbers: yearNumbers(number), sunDegrees: noons?.map(noon => norm(sunLongitude(year, Math.min(noon, span.end)) - shift)) })
  }, [start, number, year, shift])
  const position = positionAt(local)
  const slot = Math.min(SLOTS - 1, Math.floor(position))
  const elongation = year ? elongationAt(year, instant) : null
  const moon = nearestNewMoon(moons, instant)
  // Around New Year the nearest new moon can be in the year before or after.
  const moonNumber = dateOf(localTime(moon.instant, clock)).year
  const moonYear = years.of(moonNumber)
  useEffect(() => { if (inRange(yearSpan(moonNumber, clock).start)) years.want(moonNumber) }, [moonNumber])
  const trueMoon = useMemo(() => moonYear && trueNewMoon(moonYear, moon.instant), [moonYear, moon])
  const longitude = year && norm(sunLongitude(year, instant) - shift)
  const rows = readings({ local, slot, numbers: contents.numbers, moon, trueMoon, clock, longitude, elongation })
  const told = rows.find(row => row.part === chosen)

  useEffect(() => {
    if (!size?.width || !size.tall) return
    const ratio = Math.min(2, window.devicePixelRatio || 1)
    const paper = canvas.current
    const [width, tall] = [size.width * ratio, size.tall * ratio].map(Math.round)
    if (paper.width !== width || paper.height !== tall) Object.assign(paper, { width, height: tall })
    const pen = paper.getContext('2d')
    const view = discView(size.width, size.tall, near, chosen)
    pen.setTransform(1, 0, 0, 1, 0, 0)
    pen.clearRect(0, 0, width, tall)
    pen.setTransform(ratio * view.unit, 0, 0, ratio * view.unit, ratio * view.x, ratio * view.y)
    if (near) {
      // Only the days that are in the window.
      const reach = Math.min(182, Math.ceil(Math.asin(Math.min(1, size.tall / 2 / view.unit / 84)) / (2 * Math.PI) * SLOTS) + 2)
      const slots = view.isEdge ? Array.from({ length: 2 * reach + 1 }, (_, i) => (slot - reach + i + SLOTS) % SLOTS) : ALL
      drawDisc(pen, contents, position, { slots })
    } else {
      const wide = Math.ceil(2 * (RADIUS + 1) * view.unit * ratio)
      if (picture.current?.contents !== contents || picture.current.wide !== wide) {
        const disc = document.createElement('canvas')
        disc.width = disc.height = wide
        const discPen = disc.getContext('2d')
        discPen.setTransform(ratio * view.unit, 0, 0, ratio * view.unit, wide / 2, wide / 2)
        drawDisc(discPen, contents, 0, { slots: ALL, small: true })
        picture.current = { contents, wide, disc }
      }
      pen.save()
      pen.rotate(position / SLOTS * 2 * Math.PI)
      const half = wide / 2 / view.unit / ratio
      pen.drawImage(picture.current.disc, -half, -half, 2 * half, 2 * half)
      pen.restore()
    }
    // The small disc turns in the last day of the year.
    const turning = Math.max(0, 1 - (span.end - instant) / DAY)
    drawPlate(pen, contents, { position, turning, numbersOf: yearNumbers, elongation, chosen, brightness, near })
  }, [size, near, contents, position, elongation, chosen, brightness])

  function pick(event) {
    const { left, top } = frame.current.getBoundingClientRect()
    const part = partAt(discView(size.width, size.tall, near, chosen), event.clientX - left, event.clientY - top)
    setChosen(part === chosen ? null : part)
  }

  // Whole days from the chart, so that the hour stays that of the chart.
  const settled = instantOf(Math.floor(local / DAY) * DAY + (localTime(chartInstant, clock) % DAY + DAY) % DAY, clock)
  const goTo = value => { setPlaying(false); if (inRange(value)) setInstant(value) }
  const move = count => moveTime(settled, step, count, clock)
  const lastDay = Math.round((span.end - span.start) / DAY) - 1
  const dayNumber = Math.max(0, Math.min(lastDay, Math.floor((instant - span.start) / DAY)))
  const slider = step === 'day'
    ? { max: lastDay, value: dayNumber, onChange: event => goTo(moveTime(settled, 'day', Number(event.target.value) - dayNumber, clock)), 'aria-label': 'Day of the year', 'aria-valuetext': dateName(local) }
    : { max: DISC_YEARS - 1, value: number - start, onChange: event => goTo(moveTime(settled, 'year', Number(event.target.value) - (number - start), clock)), 'aria-label': 'Year on the disc', 'aria-valuetext': yearName(number) }
  const isMoved = Math.abs(settled - chartInstant) >= 30000

  return (
    <dialog ref={dialog} aria-label="Gdańsk clock" onClose={onClose} style={{ ...neutralPart(brightness), width: '100vw', height: '100dvh' }}
      className="m-0 p-0 max-w-none max-h-none border-0 bg-[#03070d] text-slate-100 overflow-y-auto">
      <div className="min-h-full lg:h-full flex flex-col">
        <div className="p-4 sm:p-6 pb-0 sm:pb-0 flex items-start justify-between gap-4 lg:absolute lg:inset-x-0 lg:pointer-events-none">
          <div>
            <h2 className="text-[17px] sm:text-xl tracking-[0.18em] uppercase">Gdańsk Clock</h2>
            <p className="mt-1 text-[12px] text-slate-200">{dateName(local)} · The calendar disc of 1470</p>
          </div>
          <button type="button" onClick={() => dialog.current.close()} aria-label="Close" className="pointer-events-auto -m-2 p-3 text-slate-200 hover:text-white">
            <svg viewBox="0 0 12 12" aria-hidden="true" className="w-4 h-4"><path d="M1 1l10 10M11 1L1 11" stroke="currentColor" strokeWidth="1.2"/></svg>
          </button>
        </div>

        <div className="flex-1 min-h-0 flex flex-col lg:grid lg:grid-cols-[14rem_minmax(0,1fr)_14rem] xl:grid-cols-[17rem_minmax(0,1fr)_17rem] lg:gap-6 px-3 sm:px-6 pt-2 lg:pt-5">
          <ul className="order-2 lg:order-1 lg:self-center lg:mt-12 w-full max-w-xl mx-auto grid grid-cols-2 lg:grid-cols-1 gap-x-3">
            {rows.map(({ part, name, value }) => (
              <li key={part}>
                <button type="button" aria-pressed={chosen === part} onClick={() => setChosen(chosen === part ? null : part)}
                  className="w-full px-2 py-0.5 lg:py-1.5 rounded text-left hover:bg-white/5 aria-pressed:bg-white/10">
                  <span className="block text-[10px] text-slate-400">{name}</span>
                  <span className="block text-[13px] lg:text-[14px] tabular-nums text-slate-100">{value}</span>
                </button>
              </li>
            ))}
          </ul>
          <div ref={frame} onClick={pick} className="order-1 lg:order-2 relative w-full max-w-[34rem] lg:max-w-none mx-auto aspect-square lg:aspect-auto lg:h-full min-h-0 overflow-hidden cursor-pointer">
            <canvas ref={canvas} role="img" aria-label={`Calendar disc for ${dateName(local)}`} className="absolute inset-0 w-full h-full"/>
            {years.failed && <div role="status" className="absolute inset-x-0 bottom-2 text-center text-[12px] text-slate-200">
              Could not load the Sun and Moon. <button type="button" onClick={event => { event.stopPropagation(); years.want(number) }} className="underline underline-offset-2 hover:text-white">Try again</button>
            </div>}
          </div>
          <div className="order-3 lg:self-center w-full max-w-xl mx-auto px-2 py-1 min-h-[7rem]">
            {told ? <div aria-live={playing ? 'off' : 'polite'}>
              <p className="text-[14px] tracking-[0.08em] text-white">{told.name}</p>
              {told.line && <p className="mt-1 text-[13px] italic text-slate-300" style={{ fontFamily: 'Georgia, serif' }}>{told.line.line.map((word, i) => <span key={i} className={i === told.line.word ? 'text-white underline underline-offset-4' : ''}>{word}{' '}</span>)}</p>}
              <p className="mt-1 text-[12px] leading-relaxed text-slate-200">{told.text}</p>
            </div> : <p className="text-[12px] leading-relaxed text-slate-400">Choose a line or a ring of the disc to see how it is read.</p>}
          </div>
        </div>

        <div className="sticky bottom-0 bg-[#03070d]/95 px-3 sm:px-6 pt-2 pb-3 sm:pb-4">
          <div className="mx-auto max-w-[900px]">
            <div className="flex items-center gap-1 sm:gap-2">
              <button type="button" disabled={!year && !playing} onClick={() => { if (playing) goTo(settled); else setPlaying(true) }} aria-label={playing ? 'Stop' : 'Let time go by'} className={ROUND + 'w-9 border border-slate-500/60'}>
                <svg viewBox="0 0 12 12" aria-hidden="true" className="w-3 h-3" fill="currentColor"><path d={playing ? 'M2 1h3v10H2zM7 1h3v10H7z' : 'M2.5 0.5l9 5.5-9 5.5z'}/></svg>
              </button>
              <Arrow back label={`A ${step} back`} disabled={!inRange(move(-1))} onClick={() => goTo(move(-1))}/>
              <input type="range" min={0} step={1} {...slider} className="quiet-range flex-1 min-w-0" style={{ width: '100%' }}/>
              <Arrow label={`A ${step} on`} disabled={!inRange(move(1))} onClick={() => goTo(move(1))}/>
              <span className="w-24 text-right text-[12px] tabular-nums whitespace-nowrap">{dateName(local)}</span>
            </div>
            <div className="mt-2 flex flex-wrap items-center justify-center gap-x-5 gap-y-1">
              <Choice name="What goes by" options={STEPS} value={step} onChange={next => { goTo(settled); setStep(next) }}/>
              <Choice name="View" options={VIEWS} value={near} onChange={setNear}/>
              <Choice name="Zodiac" options={ZODIACS} value={zodiac} onChange={setZodiac}/>
              <button type="button" disabled={!isMoved} onClick={() => { onPick(settled); dialog.current.close() }}
                className="py-1.5 text-[11px] text-slate-200 underline underline-offset-2 hover:text-white disabled:opacity-40">Chart for this day</button>
            </div>
          </div>
        </div>
      </div>
    </dialog>
  )
}

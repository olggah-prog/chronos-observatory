import { useEffect, useRef, useState } from 'react'
import { neutralPart } from '../utils/brightness'
import { FIRST_YEAR, LAST_YEAR, clockOf, dateName, dateOf, dayName, yearName } from '../utils/calendar'
import { inRange, instantOf, localTime, moveTime } from '../utils/time'
import { ANIMALS, CYCLE, ELEMENTS, cycleStart, endOf, friendsOf, jupiterAt, nameOfYear, rivalOf, startOf, yearAt } from '../utils/yearAnimals'
import Choice from './Choice'
import YearAnimalsDial, { CHINESE_FONT } from './YearAnimalsDial'
import { t } from '../i18n'

const DAY = 86400000
const PLAY_DAY = 5 // ms for a day: the hand goes around the animals in about 22 seconds
const GLIDE = 700 // ms
const TRUE_SUN_SINCE = 1645 // see chinese_year.py
const COUNTED_SINCE = 85 // from then on the years were surely only counted, see ARCHITECTURE.md
const BEGINNINGS = [
  { value: false, label: 'New Year', hint: 'The year begins with the Chinese New Year, at a new moon' },
  { value: true, label: 'Start of spring', hint: 'The year begins by the Sun, about 4 February' },
]
const ROUND = 'h-9 shrink-0 flex items-center justify-center rounded-full text-slate-100 hover:bg-white/10 disabled:opacity-40 '

function Arrow({ back, label, disabled, onClick }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} aria-label={label} title={label} className={ROUND + 'w-7'}>
      <svg viewBox="0 0 12 20" aria-hidden="true" className="w-1.5 h-2.5"><path d={back ? 'M10 2L2 10l8 8' : 'M2 2l8 8-8 8'} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/></svg>
    </button>
  )
}

const fullName = ({ element, animal }) => `${ELEMENTS[element].name} ${ANIMALS[animal].name}`
function dayMonth(local) {
  const { month, day } = dateOf(local)
  return dayName(month, day)
}

// What the dial tells: { part, name, value, hint, text }; `hint` says what it is, and `text` explains it.
function readings({ now, other, cycleOf, clock, bySun, jupiter }) {
  const { year } = now
  const name = nameOfYear(year)
  const animal = ANIMALS[name.animal]
  const element = ELEMENTS[name.element].name
  const pair = name.isYang ? [year, year + 1] : [year - 1, year]
  const friends = friendsOf(name.animal).map(i => ANIMALS[i].name)
  const rival = ANIMALS[rivalOf(name.animal)].name
  const localOf = (value, isInstant) => isInstant ? localTime(value, clock) : value
  const [start, end] = [startOf(cycleOf, year, bySun), endOf(cycleOf, year, bySun)].map(value => localOf(value, bySun))
  const western = dateOf(start).year
  const [moonStart, sunStart] = [startOf(cycleOf, western, false), startOf(cycleOf, western, true)]
  const starts = moonStart !== null && sunStart !== null
    ? t` In ${yearName(western)} the New Year was on ${dayMonth(moonStart)}, and spring began on ${dayMonth(localOf(sunStart, true))} at ${clockOf(localOf(sunStart, true))}.` : ''
  return [
    {
      part: 'animal', name: 'Animal', value: `${t(animal.name)} ${animal.chinese}`, hint: 'Of twelve years',
      text: t`Each year has one of twelve animals, always in the same order. The hand points to that of this year and goes around once in twelve years. The sign ${animal.chinese} (${animal.pinyin}) is much older than the animal: with twelve such signs people in China counted the days more than three thousand years ago. The oldest lists with animals are on bamboo strips from the 3rd century BC.`,
    },
    {
      part: 'element', name: 'Element', value: `${t(element)}, ${t(name.isYang ? 'yang' : 'yin')}`, hint: 'Of five, each for two years',
      text: t`The five elements are wood, fire, earth, metal and water, and the lines under the years have their colours. Each one rules two years in a row, first as yang, the active side, and then as yin, the quiet one. ${element} has ${yearName(pair[0])} and ${yearName(pair[1])}.`,
    },
    {
      part: 'number', name: 'Year of the sixty', value: `${name.place + 1}, ${name.chinese}`, hint: `${name.pinyin}, ${fullName(name)}`,
      text: t`Twelve animals and five elements come together in the same way only after sixty years. All sixty are on the spiral, from its inner end outwards. So the ${fullName(name)} comes back in ${yearName(year + CYCLE)}, and a 60th birthday closes a whole circle.${year < COUNTED_SINCE ? ' Years so early did not have these names yet everywhere: they are counted back here.' : ''}`,
    },
    {
      part: 'start', name: 'From and to', value: `${dateName(start)} – ${dateName(end)}`, hint: bySun ? 'From one start of spring to the next' : 'From one New Year to the next',
      text: t`A Chinese year does not begin on 1 January. By custom the animal changes at the New Year, which is nearly always the second new moon after the winter solstice. Many Chinese astrologers change it at the start of spring, when the Sun is halfway between the winter solstice and the spring equinox.${starts}${year < TRUE_SUN_SINCE ? ' The New Year in calendars of that time can differ by a day, and rarely by a month.' : ''}`,
      warning: other && other.year !== year ? t`This day lies between the two beginnings. It is in the year of the ${fullName(nameOfYear(bySun ? other.year : year))} by the New Year, and of the ${fullName(nameOfYear(bySun ? year : other.year))} by the start of spring.` : null,
    },
    {
      part: 'friends', name: 'Friends and rival', value: `${friends.join(', ')}; ${rival}`, hint: 'By their places in the circle',
      text: t`In Chinese astrology three animals that are a third of the circle apart are friends, like planets in a trine: ${[animal.name, ...friends].join(', ')}. The animal straight across is the rival, as in an opposition: here it is the ${rival}.`,
    },
    {
      part: 'jupiter', name: 'Jupiter', value: t`At the ${ANIMALS[jupiter.animal].name}`, hint: t`In its station ${jupiter.station}`,
      text: t`At first the years were told by Jupiter, the Year Star. It goes around the sky in nearly twelve years, one part a year, but against the order of the animals. So a double was thought up that goes the other way, and the place of the double gave the year its name. Jupiter needs only 11.86 years and gets ahead by one part in about 86 years. That is why since the 1st century the years are simply counted, and the hand no longer follows Jupiter.`,
    },
  ]
}

/**
 * The twelve animals and five elements of the Chinese years, as a dial that is set for the chart. It opens at `instant` and does not
 * move the chart until `onPick(instant)`. `load(first)` gets the sixty years from that one, see chinese_year.py.
 */
export default function YearAnimalsWindow({ instant: chartInstant, clock, brightness, load, onPick, onClose }) {
  const dialog = useRef(null)
  const cycles = useRef(new Map())
  const [, setLoaded] = useState(0)
  const [failed, setFailed] = useState(false)
  const [instant, setInstant] = useState(chartInstant)
  const [playing, setPlaying] = useState(false)
  const [bySun, setBySun] = useState(false)
  const [chosen, setChosen] = useState(null)
  const [animal, setAnimal] = useState(null)
  const gliding = useRef(0)

  const cycleOf = first => cycles.current.get(first) || null
  const momentOf = value => ({ instant: value, local: localTime(value, clock) })
  const westernOf = value => dateOf(localTime(value, clock)).year
  const yearOf = (value, sun = bySun) => yearAt(cycleOf, momentOf(value), westernOf(value), sun)

  function want(first) {
    if (cycles.current.has(first)) return
    cycles.current.set(first, null)
    setFailed(false)
    load(first).then(cycle => {
      cycles.current.set(first, cycle)
      setLoaded(count => count + 1)
    }).catch(() => {
      cycles.current.delete(first)
      setFailed(true)
    })
  }

  // In the first weeks of a western year the Chinese one can still belong to the sixty years before.
  const western = westernOf(instant)
  const needed = [cycleStart(western), cycleStart(western - 1)]
  if (playing) needed.push(cycleStart(western + 4))
  const wantNeeded = () => new Set(needed).forEach(want)
  useEffect(wantNeeded, [needed.join()])

  useEffect(() => {
    dialog.current.showModal()
    return () => cancelAnimationFrame(gliding.current)
  }, [])

  const latest = useRef({})
  latest.current = { instant, yearOf }
  useEffect(() => {
    if (!playing) return
    let request
    let before = performance.now()
    const tick = time => {
      request = requestAnimationFrame(tick)
      const next = latest.current.instant + Math.min(100, time - before) / PLAY_DAY * DAY
      before = time
      if (!inRange(next)) setPlaying(false)
      else if (latest.current.yearOf(next)) setInstant(next) // else it waits for the next sixty years
    }
    request = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(request)
  }, [playing])

  const now = yearOf(instant)
  const other = yearOf(instant, !bySun)
  const first = now && cycleStart(now.year)
  const jupiter = now && jupiterAt(cycleOf(first), instant)
  const rows = now && readings({ now, other, cycleOf, clock, bySun, jupiter })
  const told = rows?.find(row => row.part === chosen)
  const warning = rows?.find(row => row.warning)?.warning
  const local = localTime(instant, clock)
  const label = now ? t`${yearName(now.year)}, year of the ${fullName(nameOfYear(now.year))}` : ''

  // Whole days from the chart, so that the hour stays that of the chart.
  const settled = instantOf(Math.floor(local / DAY) * DAY + (localTime(chartInstant, clock) % DAY + DAY) % DAY, clock)

  function goTo(value, smoothly) {
    cancelAnimationFrame(gliding.current)
    setPlaying(false)
    if (!inRange(value)) return
    if (!smoothly || !yearOf(value) || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return setInstant(value)
    const start = performance.now()
    const from = instant
    const draw = time => {
      const part = Math.min(1, Math.max(0, (time - start) / GLIDE))
      const eased = part * part * (3 - 2 * part)
      setInstant(part < 1 ? from + (value - from) * eased : value)
      if (part < 1) gliding.current = requestAnimationFrame(draw)
    }
    gliding.current = requestAnimationFrame(draw)
  }

  // The day of the chart in another Chinese year, or the nearest day that is in it.
  const chartYear = yearOf(chartInstant)
  function dayIn(year) {
    if (!chartYear) return moveTime(chartInstant, 'year', year - western, clock)
    let day = moveTime(chartInstant, 'year', year - chartYear.year, clock)
    for (let tries = 0; tries < 60; tries++) {
      const found = yearOf(day)
      if (!found || found.year === year) break
      day = moveTime(day, 'day', found.year < year ? 1 : -1, clock)
    }
    return day
  }
  const canGo = year => year >= FIRST_YEAR && year <= LAST_YEAR && inRange(moveTime(chartInstant, 'year', year - (chartYear?.year ?? western), clock))
  const goToYear = (year, smoothly = true) => { if (canGo(year)) goTo(dayIn(year), smoothly) }

  function choose(part) {
    setAnimal(null)
    setChosen(part === chosen ? null : part)
  }
  function chooseAnimal(i) {
    setChosen(null)
    setAnimal(i === animal ? null : i)
  }
  const sixty = by => {
    const from = first + by * CYCLE
    return <button type="button" disabled={!canGo(now.year + by * CYCLE)} onClick={() => goToYear(now.year + by * CYCLE, false)} title={by < 0 ? 'The sixty years before' : 'The next sixty years'}
      className="py-1.5 text-[11px] tabular-nums text-slate-200 underline underline-offset-2 hover:text-white disabled:opacity-40">{yearName(from)} – {yearName(from + CYCLE - 1)}</button>
  }
  const isMoved = Math.abs(settled - chartInstant) >= 30000

  return (
    <dialog ref={dialog} aria-label="Year animals" onClose={onClose} style={{ ...neutralPart(brightness), width: '100vw', height: '100dvh' }}
      className="m-0 p-0 max-w-none max-h-none border-0 bg-[#0a0807] text-slate-100 overflow-y-auto">
      <div className="min-h-full lg:h-full flex flex-col">
        <div className="p-4 sm:p-6 pb-0 sm:pb-0 flex items-start justify-between gap-4 lg:absolute lg:inset-x-0 lg:pointer-events-none">
          <div>
            <h2 className="text-[17px] sm:text-xl tracking-[0.18em] uppercase">Year Animals</h2>
            <p className="mt-1 text-[12px] text-slate-200">{dateName(local)}{now && t` · Year of the ${fullName(nameOfYear(now.year))}`}</p>
          </div>
          <button type="button" onClick={() => dialog.current.close()} aria-label="Close" className="window-close pointer-events-auto -m-2 p-3 text-slate-200 hover:text-white">
            <svg viewBox="0 0 12 12" aria-hidden="true" className="w-4 h-4"><path d="M1 1l10 10M11 1L1 11" stroke="currentColor" strokeWidth="1.2"/></svg>
          </button>
        </div>

        <div className="flex-1 min-h-0 flex flex-col lg:grid lg:grid-cols-[14rem_minmax(0,1fr)_14rem] xl:grid-cols-[17rem_minmax(0,1fr)_17rem] lg:gap-6 px-3 sm:px-6 pt-2 lg:pt-5">
          <ul className="order-2 lg:order-1 lg:self-center lg:mt-12 w-full max-w-xl mx-auto grid grid-cols-2 lg:grid-cols-1 gap-x-3">
            {rows?.map(({ part, name, value, hint }) => (
              <li key={part}>
                <button type="button" aria-pressed={chosen === part} onClick={() => choose(part)}
                  className="w-full px-2 py-0.5 lg:py-1 rounded text-start hover:bg-white/5 aria-pressed:bg-white/10">
                  <span className="block text-[10px] text-slate-400">{name}</span>
                  <span className="block text-[13px] lg:text-[14px] tabular-nums text-slate-100">{value}</span>
                  <span className="hidden lg:block text-[11px] text-slate-400">{hint}</span>
                </button>
              </li>
            ))}
          </ul>
          <div className="order-1 lg:order-2 relative w-full max-w-[34rem] lg:max-w-none mx-auto aspect-square lg:aspect-auto lg:h-full min-h-0">
            {now && <YearAnimalsDial first={first} now={now} jupiter={jupiter} chosen={chosen} animal={animal} brightness={Math.max(0, brightness)} label={label}
              onYear={goToYear} onAnimal={chooseAnimal} onChoose={choose}/>}
            {(failed || !now) && <div role="status" className="absolute inset-0 flex flex-col items-center justify-center gap-3 px-6 text-center text-[12px] text-slate-200">
              {failed ? <>Could not load these years.<button type="button" onClick={wantNeeded} className="underline underline-offset-2 hover:text-white">Try again</button></> : 'Calculating…'}
            </div>}
          </div>
          <div className="order-3 lg:self-center w-full max-w-xl mx-auto px-2 py-1 min-h-[7rem]" aria-live={playing ? 'off' : 'polite'}>
            {now && animal !== null ? <>
              <p className="text-[14px] tracking-[0.08em] text-white">{ANIMALS[animal].name} <span className="text-[18px]" style={{ fontFamily: CHINESE_FONT }}>{ANIMALS[animal].chinese}</span></p>
              <p className="mt-1 text-[12px] leading-relaxed text-slate-200">Its years in these sixty. Choose one to go there.</p>
              <ul className="mt-1">
                {[0, 1, 2, 3, 4].map(turn => first + animal + 12 * turn).map(year => (
                  <li key={year}><button type="button" disabled={!canGo(year)} onClick={() => goToYear(year)} aria-current={year === now.year ? 'date' : undefined}
                    className="py-1 flex items-center gap-2 text-[13px] tabular-nums text-slate-300 hover:text-white disabled:opacity-40 aria-[current]:text-white">
                    <span aria-hidden="true" className="w-3 h-0.5" style={{ background: ELEMENTS[nameOfYear(year).element].color }}/>{yearName(year)} <span className="text-slate-400">{ELEMENTS[nameOfYear(year).element].name}</span>
                  </button></li>
                ))}
              </ul>
            </> : told ? <>
              <p className="text-[14px] tracking-[0.08em] text-white">{told.name}</p>
              {told.warning && <p className="mt-1 text-[12px] leading-relaxed text-amber-200">{told.warning}</p>}
              <p className="mt-1 text-[12px] leading-relaxed text-slate-200">{told.text}</p>
            </> : <div className="text-[12px] leading-relaxed text-slate-300">
              {warning && !playing && <p className="mb-2 text-amber-200">{warning}</p>}
              <p>The animals of the Chinese years stand around the dial, and the hand points to the one of the year.</p>
              <p className="mt-2">Inside are sixty years on a spiral: find the year of a birth, and the animal is on the outside in the same direction. Choose a year to go there, or a line of the list to see what it means.</p>
            </div>}
          </div>
        </div>

        <div className="sticky bottom-0 bg-[#0a0807]/95 max-sm:bg-[#0a0807] px-3 sm:px-6 pt-2 pb-3 sm:pb-4">
          <div className="mx-auto max-w-[900px]">
            <div className="time-row flex items-center gap-1 sm:gap-2">
              <button type="button" disabled={!now && !playing} onClick={() => { if (playing) goTo(settled); else { cancelAnimationFrame(gliding.current); setPlaying(true) } }} aria-label={playing ? 'Stop' : 'Let the years go by'} className={ROUND + 'w-9 border border-slate-500/60'}>
                <svg viewBox="0 0 12 12" aria-hidden="true" className="w-3 h-3" fill="currentColor"><path d={playing ? 'M2 1h3v10H2zM7 1h3v10H7z' : 'M2.5 0.5l9 5.5-9 5.5z'}/></svg>
              </button>
              <Arrow back label="A year back" disabled={!now || !canGo(now.year - 1)} onClick={() => goToYear(now.year - 1)}/>
              <input type="range" min={0} max={CYCLE - 1} step={1} disabled={!now} value={now ? now.year - first : 0} onChange={event => goToYear(first + Number(event.target.value), false)}
                aria-label="Year of the sixty" aria-valuetext={label} className="quiet-range flex-1 min-w-0" style={{ width: '100%' }}/>
              <Arrow label="A year on" disabled={!now || !canGo(now.year + 1)} onClick={() => goToYear(now.year + 1)}/>
              <span className="w-24 text-end text-[12px] tabular-nums whitespace-nowrap">{dateName(local)}</span>
            </div>
            <div className="mt-2 flex flex-wrap items-center justify-center gap-x-5 gap-y-1">
              {now && sixty(-1)}
              <Choice name="When the year begins" options={BEGINNINGS} value={bySun} onChange={setBySun}/>
              {now && sixty(1)}
              <button type="button" disabled={!isMoved} onClick={() => { onPick(settled); dialog.current.close() }}
                className="py-1.5 text-[11px] text-slate-200 underline underline-offset-2 hover:text-white disabled:opacity-40">Chart for this day</button>
              <span className="text-[10px] text-slate-400">Animals: <a href="https://openmoji.org" target="_blank" rel="noreferrer" className="underline underline-offset-2 hover:text-slate-200">OpenMoji</a>, CC BY-SA 4.0 · Dragon: <a href="/licenses/noto-emoji-OFL.txt" target="_blank" rel="noreferrer" className="underline underline-offset-2 hover:text-slate-200">Noto Emoji</a></span>
            </div>
          </div>
        </div>
      </div>
    </dialog>
  )
}

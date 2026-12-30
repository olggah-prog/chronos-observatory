import { useEffect, useMemo, useRef, useState } from 'react'
import { useYears } from '../hooks/useYears'
import { neutralPart } from '../utils/brightness'
import { clockOf, dateName, dateOf } from '../utils/calendar'
import { EGYPT, decansOfYear, instantAt, isBeltUp, readNight } from '../utils/decans'
import { covers, siderealAt, turnedAt } from '../utils/skyYear'
import { inRange, instantOf, localTime, moveTime, yearSpan } from '../utils/time'
import Choice from './Choice'
import NutSky from './NutSky'
import SahSky from './SahSky'
import { language, t } from '../i18n'

const [MINUTE, DAY] = [60000, 86400000]
const PLAY_DAY = { day: 60000, year: 260 } // ms for a day
const STEPS = [
  { value: 'day', label: 'Night', hint: 'The hours go by, from noon to noon' },
  { value: 'year', label: 'Year', hint: 'The days go by, always at the same hour' },
]
const NEAR = 0.5 // degrees: a chart so near to Luxor has the same sky
const VIEW_WIDTH = 380 // of the drawing, see NutSky.jsx
const VIEW_TALL = 246
const ROUND = 'h-9 shrink-0 flex items-center justify-center rounded-full text-slate-100 hover:bg-white/10 disabled:opacity-40 '

function Arrow({ back, label, disabled, onClick }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} aria-label={label} title={label} className={ROUND + 'w-7 max-sm:w-9'}>
      <svg viewBox="0 0 12 20" aria-hidden="true" className="w-1.5 h-2.5"><path d={back ? 'M10 2L2 10l8 8' : 'M2 2l8 8-8 8'} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/></svg>
    </button>
  )
}

const ordinal = number => language !== 'en' ? String(number) : `${number}${{ 1: 'st', 2: 'nd', 3: 'rd' }[number] || 'th'}`
const SURE = {
  sure: title => t`We know this one: it is ${title}.`,
  probable: title => t`It is most probably ${title}.`,
  proposed: title => t`One proposal is that it is ${title}. This is not certain.`,
}

/** What is known about a decan, in plain words. */
function aboutDecan({ name, star, part, unread, note, half }) {
  const which = star ? SURE[star.sure](star.title) : part ? 'It is a part of Orion, but we do not know which stars.' : 'Nobody knows today which star it was. It is drawn where its turn comes between the known ones.'
  return [
    unread ? 'Its Egyptian name cannot be read with certainty.' : '',
    which,
    note,
    half === 0 ? t`${name} never rises at this place.` : half === 180 ? t`${name} never sets at this place.` : '',
  ].filter(Boolean).map(t).join(' ')
}

// What the picture tells: { part, name, value, hint, text }; `hint` says what it is, and `text` how to read it.
function readings(night, timeOf, sahIsUp) {
  const { hour, isNight, hourLength, last, highest, dawn, twelve, hidden } = night
  const ofTables = decan => decan.hour ? t` In the old star tables its rising marks the ${ordinal(decan.hour)} hour of this night.` : ''
  return [
    {
      part: 'hour', name: 'Hour of the night', value: hour === null ? 'No sunrise or sunset' : isNight ? t`${ordinal(hour)} of 12` : 'It is day', hint: 'Twelve equal parts from sunset to sunrise',
      text: t`The twelve boxes in the body of Nut are the hours of the night. The first begins at sunset, the last ends at sunrise.${hourLength === null ? '' : t` Tonight each of them lasts ${Math.round(hourLength)} minutes. In winter they are longer, in summer shorter.`}`,
    },
    {
      part: 'sun', name: 'The Sun', value: hour === null ? 'Does not rise or set' : isNight ? 'Inside Nut' : 'In the sky', hint: 'Swallowed at sunset, born at sunrise',
      text: 'The Egyptians said that Nut, the sky, swallows the Sun in the evening. All night it travels through her body, from her mouth to her thighs, and in the morning she gives birth to it again. This is told in the Book of the Night, painted in the tombs of the pharaohs.',
    },
    {
      part: 'last', name: 'Rose last', value: last?.name || 'None', hint: 'The star clock: who has just come up',
      text: t`The decans are 36 stars or groups of stars that rise one after another, a new one about every 40 minutes. Whoever saw which one had just come up in the east knew the hour.${last ? ofTables(last) : ''}`,
    },
    {
      part: 'highest', name: 'Highest now', value: highest?.name || 'None', hint: 'Half of its way is behind it',
      text: 'This decan is in the middle of its way from east to west. Later Egyptian star clocks watched the stars here, and not at their rising.',
    },
    {
      part: 'dawn', name: 'Decan of the day', value: dawn?.name || 'None', hint: 'The last to rise before dawn',
      text: dawn ? t`It comes up at about ${timeOf(dawn.rises)}, just before the sky gets light. It keeps this place for about ten days, then the next decan takes over. 36 decans of ten days make 360 days, and the Egyptians added five more to the year.` : 'At this place the night does not get dark now, so no decan can be seen before dawn.',
    },
    {
      part: 'twelve', name: 'Decans of the hours', value: twelve.length ? t`${twelve[0].name} to ${twelve.at(-1).name}` : 'None', hint: 'Marked in gold, twelve for a night',
      text: t`The old star tables give twelve decans for each night. The last of them rises just before dawn, and the others are the eleven that rise before it.${twelve.length && twelve.length < 12 ? t` This night is so short that only ${twelve.length} of them rise in the dark.` : ''} Many historians think that this is why the night has twelve hours.`,
    },
    {
      part: 'hidden', name: 'Resting in the Duat', value: hidden.length === 1 ? '1 decan' : t`${hidden.length} decans`, hint: 'Too near the Sun to be seen',
      text: 'These decans are too near to the Sun and are up only by day. How many there are changes with the season and the place. The Egyptians said that a decan spends 70 days in the Duat, the world below, and is then born again. Making a mummy took 70 days too.',
    },
    {
      part: 'sah', name: 'Sah, our Orion', value: !sahIsUp ? 'Below the horizon' : isNight ? 'In the sky' : 'Up by day', hint: 'The constellation of Osiris',
      text: 'Sah is the Egyptian name for the stars of our Orion and some below it. The Pyramid Texts, about 2350 BC, already join him with Osiris. Sirius, who follows him over the sky, was joined with Isis, his wife.',
      more: [
        'The three stars of the Belt are the prongs of his crown, which has the shape of the sign for his name. The two rows of stars beside him are sceptres. So Kurt Locher read the pictures on coffin lids of about 2100 BC (1993). It is a proposal: no Egyptian text that we know says which star is which.',
        'The outline is our own drawing. The dashed lines are the Orion of today.',
      ],
    },
  ]
}

/**
 * The night sky of ancient Egypt, set for the chart: Nut over the Earth, the decans that rise one after another, and the twelve
 * hours of the night. It opens at `instant`, the moment of the chart, for its `place` ({ name, latitude, longitude }), and does
 * not move the chart until `onPick(instant)`. `load(from)` gets the year that begins at that instant, see chinese_sky.py.
 */
export default function EgyptWindow({ instant: chartInstant, place: chartPlace, clock: chartClock, brightness, load, onPick, onClose }) {
  const dialog = useRef(null)
  const frame = useRef(null)
  const [pixels, setPixels] = useState(1)
  const [instant, setInstant] = useState(chartInstant)
  const [step, setStep] = useState('day')
  const [playing, setPlaying] = useState(false)
  const [hourOf, setHourOf] = useState(null) // while the days go by, the instant whose hour is kept
  const [inEgypt, setInEgypt] = useState(false)
  const [chosen, setChosen] = useState(null) // a reading, or the number of a decan
  const years = useYears(load, chartClock)

  const isEgypt = Math.hypot(chartPlace.latitude - EGYPT.latitude, chartPlace.longitude - EGYPT.longitude) < NEAR
  const place = inEgypt ? EGYPT : chartPlace
  const clock = inEgypt ? EGYPT : chartClock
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

  useEffect(() => {
    dialog.current.showModal()
    const measure = () => {
      const { width, height } = frame.current.getBoundingClientRect()
      setPixels(Math.max(0.5, Math.min(width / VIEW_WIDTH, height / VIEW_TALL)))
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

  const places = useMemo(() => year && decansOfYear(year), [year])
  const [night, sahIsUp] = useMemo(() => {
    if (!year) return [null, false]
    const sidereal = hourOf === null ? turnedAt(year, instant, place.longitude) : siderealAt(year, instant, hourOf, place.longitude)
    return [readNight(year, places, instant, sidereal, place.latitude), isBeltUp(year, sidereal, place.latitude)]
  }, [year, places, instant, hourOf, place])

  const local = localTime(instant, clock)
  const time = clockOf(localTime(hourOf ?? instant, clock))
  const timeOf = turn => clockOf(localTime(instantAt(night, hourOf === null ? instant : settled, turn), clock))
  const rows = night && readings(night, timeOf, sahIsUp)
  const told = rows?.find(row => row.part === chosen)
  const decan = typeof chosen === 'number' ? night?.decans[chosen] : { last: night?.last, highest: night?.highest, dawn: night?.dawn }[chosen]
  const choose = part => setChosen(part === chosen ? null : part)

  const name = place.name.split(',')[0]
  // The night is whole on the slider: it goes from noon to noon.
  const noon = Math.floor((local - DAY / 2) / DAY) * DAY + DAY / 2
  const [start, end] = [instantOf(noon, clock), instantOf(noon + DAY, clock)]
  const lastDay = Math.round((span.end - span.start) / DAY) - 1
  const dayNumber = Math.max(0, Math.min(lastDay, Math.floor((settled - span.start) / DAY)))
  const slider = step === 'day'
    ? { max: end - start - MINUTE, step: MINUTE, value: Math.max(0, Math.min(end - start - MINUTE, instant - start)), onChange: event => goTo(start + Number(event.target.value)), 'aria-label': 'Time, from noon to noon', 'aria-valuetext': time }
    : { max: lastDay, step: 1, value: dayNumber, onChange: event => goTo(settled + (Number(event.target.value) - dayNumber) * DAY), 'aria-label': 'Day of the year', 'aria-valuetext': dateName(local) }
  const move = count => moveTime(settled, step, count, clock)
  const isMoved = Math.abs(instant - chartInstant) >= 30000

  return (
    <dialog ref={dialog} aria-label="Egyptian night" onClose={onClose} style={{ ...neutralPart(brightness), width: '100vw', height: '100dvh' }}
      className="m-0 p-0 max-w-none max-h-none border-0 bg-[#03070d] text-slate-100 overflow-y-auto">
      <div className="min-h-full lg:h-full flex flex-col">
        <div className="p-4 sm:p-6 pb-0 sm:pb-0 flex items-start justify-between gap-4 lg:absolute lg:inset-x-0 lg:pointer-events-none">
          <div>
            <h2 className="text-[17px] sm:text-xl tracking-[0.18em] uppercase">Egyptian Night</h2>
            <p className="mt-1 text-[12px] text-slate-200">{dateName(local)} · {time} · {name}</p>
          </div>
          <button type="button" onClick={() => dialog.current.close()} aria-label="Close" className="window-close pointer-events-auto -m-2 p-3 text-slate-200 hover:text-white">
            <svg viewBox="0 0 12 12" aria-hidden="true" className="w-4 h-4"><path d="M1 1l10 10M11 1L1 11" stroke="currentColor" strokeWidth="1.2"/></svg>
          </button>
        </div>

        <div className="flex-1 min-h-0 flex flex-col lg:grid lg:grid-cols-[13rem_minmax(0,1fr)_13rem] xl:grid-cols-[16rem_minmax(0,1fr)_16rem] lg:gap-4 px-3 sm:px-6 pt-2 lg:pt-5">
          <ul className="order-2 lg:order-1 lg:self-center lg:mt-12 w-full max-w-xl mx-auto grid grid-cols-2 lg:grid-cols-1 gap-x-3">
            {rows?.map(({ part, name: title, value, hint }) => (
              <li key={part}>
                <button type="button" aria-pressed={chosen === part} onClick={() => choose(part)}
                  className="w-full px-2 py-0.5 lg:py-1 rounded text-start hover:bg-white/5 aria-pressed:bg-white/10">
                  <span className="block text-[10px] text-slate-400">{title}</span>
                  <span className="block text-[13px] lg:text-[14px] tabular-nums text-slate-100">{value}</span>
                  <span className="hidden lg:block text-[11px] text-slate-400">{hint}</span>
                </button>
              </li>
            ))}
          </ul>
          <div ref={frame} className="order-1 lg:order-2 relative w-full max-w-[44rem] lg:max-w-none mx-auto aspect-[380/246] lg:aspect-auto lg:h-full min-h-0">
            {night && chosen === 'sah' && <SahSky pixels={pixels} label={t`Osiris as the constellation Sah, with Orion’s Belt as his crown`}/>}
            {night && chosen !== 'sah' && <NutSky night={night} chosen={chosen} onChoose={choose} pixels={pixels} label={t`The sky goddess Nut over ${name}, ${dateName(local)}, ${time}`}/>}
            {(years.failed || !night) && <div role="status" className="absolute inset-0 flex flex-col items-center justify-center gap-3 px-6 text-center text-[12px] text-slate-200">
              {years.failed ? <>Could not load this year.<button type="button" onClick={() => years.want(number)} className="underline underline-offset-2 hover:text-white">Try again</button></> : 'Calculating…'}
            </div>}
          </div>
          <div className="order-3 lg:self-center w-full max-w-xl mx-auto px-2 py-1 min-h-[9rem]">
            {told || decan ? <div aria-live={playing ? 'off' : 'polite'} className="text-[12px] leading-relaxed text-slate-200">
              {told && <>
                <p className="text-[14px] tracking-[0.08em] text-white">{told.name}</p>
                <p className="mt-1">{told.text}</p>
                {told.more?.map(text => <p key={text} className="mt-2">{text}</p>)}
                {told.part === 'sah' && <button type="button" onClick={() => setChosen(null)} className="mt-2 underline underline-offset-2 hover:text-white">Back to Nut</button>}
              </>}
              {decan && <div className={told ? 'mt-3' : ''}>
                <div className="flex items-center justify-between">
                  <p className="text-[14px] tracking-[0.08em] text-white">{decan.name}</p>
                  {typeof chosen === 'number' && <span className="time-row sm:hidden flex -my-1.5">
                    <Arrow back label="The decan before" onClick={() => setChosen((chosen + 35) % 36)}/>
                    <Arrow label="The next decan" onClick={() => setChosen((chosen + 1) % 36)}/>
                  </span>}
                </div>
                {decan.meaning && <p className="text-slate-300">{decan.meaning}</p>}
                {(!told || told.part === 'highest') && night.twelve.length > 0 && (decan.hour
                  ? <p className="mt-1 text-[#e0b765]">{t`It marks the ${ordinal(decan.hour)} hour of this night. It rises at about ${timeOf(decan.rises)}.`}</p>
                  : <p className="mt-1">{decan.rises === null ? 'It marks no hour on this night.' : t`It marks no hour on this night. It rises at about ${timeOf(decan.rises)}.`}</p>)}
                <p className="mt-1">{aboutDecan(decan)}</p>
                {decan.part && <button type="button" onClick={() => setChosen('sah')} className="mt-1 underline underline-offset-2 hover:text-white">See Orion as Osiris</button>}
                {!told && !decan.seen && night.twelve.length > 0 && <p className="mt-1">It is not seen on this night.</p>}
              </div>}
            </div> : <div className="text-[12px] leading-relaxed text-slate-300">
              <p className="text-slate-100">Press any star to see which decan it is and which hour of the night it marks.</p>
              <p className="mt-2">The woman is Nut, the sky of the Egyptians. She bends over the Earth and touches it with her feet in the east and her hands in the west.</p>
              <p className="mt-2">Below her go the 36 decans, the stars of the oldest star clock. They rise in the east one by one, and so show the hour of the night.</p>
              <p className="mt-2">Bold stars: we know or can guess which ones they are. Thin stars: lost, only the name and the order are left. Gold: the twelve that mark the hours tonight, each with its number.</p>
            </div>}
          </div>
        </div>

        <div className="sticky bottom-0 bg-[#03070d]/95 max-sm:bg-[#03070d] px-3 sm:px-6 pt-2 pb-3 sm:pb-4">
          <div className="mx-auto max-w-[900px]">
            <div className="time-row flex items-center gap-1 sm:gap-2">
              <button type="button" disabled={!night} onClick={play} aria-label={playing ? 'Stop' : 'Let time go by'} className={ROUND + 'w-9 border border-slate-500/60'}>
                <svg viewBox="0 0 12 12" aria-hidden="true" className="w-3 h-3" fill="currentColor"><path d={playing ? 'M2 1h3v10H2zM7 1h3v10H7z' : 'M2.5 0.5l9 5.5-9 5.5z'}/></svg>
              </button>
              <Arrow back label={t`A ${step} back`} disabled={!inRange(move(-1))} onClick={() => goTo(move(-1))}/>
              <input type="range" min={0} {...slider} className="quiet-range flex-1 min-w-0" style={{ width: '100%' }}/>
              <Arrow label={t`A ${step} on`} disabled={!inRange(move(1))} onClick={() => goTo(move(1))}/>
              <span className="w-24 text-end text-[12px] tabular-nums whitespace-nowrap">{step === 'day' ? time : dateName(local)}</span>
            </div>
            <div className="mt-2 flex flex-wrap items-center justify-center gap-x-5 gap-y-1">
              <Choice name="What goes by" options={STEPS} value={step} onChange={next => { goTo(settled); setStep(next) }}/>
              {!isEgypt && <Choice name="Place of the sky" options={[{ value: false, label: chartPlace.name.split(',')[0], hint: 'The sky over the place of the chart' }, { value: true, label: 'Egypt', hint: 'The sky over Luxor, the ancient Thebes, at the same moment' }]} value={inEgypt} onChange={setInEgypt}/>}
              <button type="button" disabled={!isMoved} onClick={() => { onPick(Math.round(settled / MINUTE) * MINUTE); dialog.current.close() }}
                className="py-1.5 text-[11px] text-slate-200 underline underline-offset-2 hover:text-white disabled:opacity-40">Chart for this moment</button>
            </div>
          </div>
        </div>
      </div>
    </dialog>
  )
}

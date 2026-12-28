import { useEffect, useRef, useState } from 'react'
import { usePlay } from '../hooks/usePlay'
import { neutralPart } from '../utils/brightness'
import { dateName, dateOf, yearName } from '../utils/calendar'
import { AGES, ELEMENT_COLOR, FIRST_TIME, LAST_TIME, PHASES, meetingAt, meetings, phaseAt, signOf } from '../utils/greatConjunctions'
import { localTime } from '../utils/time'
import Choice from './Choice'
import ElementAges from './ElementAges'
import TrigonFigure from './TrigonFigure'
import { t } from '../i18n'

const PLAY_TIME = 70000 // ms for the 7000 years
const PHASE_NAME = { at: 'Conjunction', square: 'Jupiter 90° ahead', opposition: 'Opposition', last: 'Jupiter 90° behind' }
const ZODIACS = [{ value: 'sidereal', label: 'Sidereal' }, { value: 'tropical', label: 'Tropical' }]
const TURN = { tropical: 800, sidereal: 880 } // years until the meetings are back in the same element
const LINK = 'underline underline-offset-2 hover:text-white'
const DATE = 'underline underline-offset-2 decoration-slate-600 hover:text-white'
const SOURCES = [
  ['Kepler’s drawing', 'https://www.lindahall.org/about/news/scientist-of-the-day/johannes-kepler-3/'],
  ['Abu Ma’shar', 'https://iranicaonline.org/articles/abu-masar-jafar-b'],
]

const partOf = instant => Math.max(0, Math.min(1, (instant - FIRST_TIME) / (LAST_TIME - FIRST_TIME)))

function degreeText(longitude) {
  const minutes = Math.floor((longitude % 30) * 60)
  return `${Math.floor(minutes / 60)}°${String(minutes % 60).padStart(2, '0')}′`
}

function Meeting({ meeting, next, instant, zodiac, clock, onGo }) {
  const sign = signOf(meeting.place[zodiac])
  const date = time => dateName(localTime(time, clock))
  const current = phaseAt(meeting, instant)
  const rows = [...PHASES.map((phase, i) => ({ name: PHASE_NAME[phase], times: meeting[phase], isNow: i === current })), next && { name: 'Next conjunction', times: next.at }]
  return <>
    <p className="text-[17px] tracking-[0.06em] text-white tabular-nums">{date(meeting.time)}</p>
    <p className="mt-1 text-[13px] text-slate-200 tabular-nums">{sign.name} <bdi dir="ltr">{degreeText(meeting.place[zodiac])}</bdi> · <span style={{ color: ELEMENT_COLOR[sign.element] }}>{sign.element}</span></p>
    <p className="mt-1 text-[12px] leading-relaxed text-slate-400 lg:min-h-[2.5rem]">{meeting.at.length > 1 ? 'Three conjunctions in one cycle: the Earth overtook both planets just then, and they seemed to go backwards.'
      : t`Jupiter passed ${meeting.apart[0].toFixed(2)}° from Saturn.`}</p>
    <dl className="mt-3 text-[12px]">
      {rows.filter(row => row?.times.length).map(({ name, times, isNow }) => (
        <div key={name} className={'grid grid-cols-[8.5rem_minmax(0,1fr)] gap-3 px-2 py-1 rounded ' + (isNow ? 'bg-white/10 text-white' : 'text-slate-300')}>
          <dt className="first-letter:uppercase">{name}</dt>
          <dd className="flex flex-wrap gap-x-3 tabular-nums">{times.map(time => <button key={time} type="button" onClick={() => onGo(time)} className={DATE}>{date(time)}</button>)}</dd>
        </div>
      ))}
    </dl>
  </>
}

function Ages({ index, zodiac, onGo }) {
  const ages = AGES[zodiac]
  const now = ages.findIndex(({ last }) => index <= last)
  const from = Math.max(0, Math.min(ages.length - 4, now - 1))
  const yearAt = i => yearName(dateOf(meetings[i].time).year)
  return (
    <ul aria-label="Ages of the elements" className="mt-3 border-t border-white/10 pt-2">
      {ages.slice(from, from + 4).map((age, i) => (
        <li key={age.first}>
          <button type="button" aria-pressed={from + i === now} onClick={() => onGo(meetings[age.first].time)}
            className="w-full px-2 py-1 rounded grid grid-cols-[8.5rem_minmax(0,1fr)] gap-3 text-start text-[12px] text-slate-300 hover:bg-white/10 aria-pressed:bg-white/10 aria-pressed:text-white">
            <span className="first-letter:uppercase" style={{ color: ELEMENT_COLOR[age.element] }}>{age.element}</span>
            <span className="tabular-nums">{ages[from + i + 1] ? t`${yearAt(age.first)} to ${yearAt(age.last + 1)}` : t`from ${yearAt(age.first)}`}</span>
          </button>
        </li>
      ))}
    </ul>
  )
}

/**
 * The great conjunctions through 7000 years: the triangle that they draw on the zodiac, the phases of the cycle at the chosen time and the ages of
 * the elements. It opens at `instant`. `onPick(instant)`, if there is one, moves the chart.
 */
export default function JupiterSaturnWindow({ instant, zodiac: chartZodiac, clock, brightness, onPick, onClose }) {
  const dialog = useRef(null)
  const frame = useRef(null)
  const [size, setSize] = useState(0)
  const [zodiac, setZodiac] = useState(chartZodiac)
  const play = usePlay(partOf(instant), PLAY_TIME)
  const shown = play.moved ? FIRST_TIME + play.part * (LAST_TIME - FIRST_TIME) : instant
  const index = meetingAt(shown)
  const date = dateName(localTime(shown, clock))
  const goTo = time => play.move(partOf(time))
  const title = t('Jupiter and Saturn')

  useEffect(() => {
    dialog.current.showModal()
    const measure = () => {
      const { width, height } = frame.current.getBoundingClientRect()
      setSize(Math.floor(window.innerWidth >= 1024 ? Math.min(width, height) : Math.min(width, 560)))
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(frame.current)
    return () => observer.disconnect()
  }, [])

  return (
    <dialog ref={dialog} aria-label={title} onClose={onClose} style={{ ...neutralPart(brightness), width: '100vw', height: '100dvh' }}
      className="m-0 p-0 max-w-none max-h-none border-0 bg-[#050b14] text-start text-slate-100 overflow-y-auto">
      <div className="min-h-full lg:h-full flex flex-col">
        <div className="p-4 sm:p-6 pb-2 sm:pb-2 flex items-start justify-between gap-4">
          <div>
            <h2 className="text-[17px] sm:text-xl tracking-[0.18em] uppercase">{title}</h2>
            <p className="mt-1 text-[15px] tabular-nums text-[#ffd36b]">{date}</p>
          </div>
          <button type="button" onClick={() => dialog.current.close()} aria-label="Close" className="-m-2 p-3 text-slate-200 hover:text-white">
            <svg viewBox="0 0 12 12" aria-hidden="true" className="w-4 h-4"><path d="M1 1l10 10M11 1L1 11" stroke="currentColor" strokeWidth="1.2"/></svg>
          </button>
        </div>
        <div className="flex-1 min-h-0 grid grid-cols-1 gap-5 lg:gap-8 px-4 sm:px-6 lg:grid-cols-[minmax(0,1fr)_25rem]">
          <div ref={frame} className="min-h-0 min-w-0 flex items-center justify-center lg:overflow-hidden">
            {size > 0 && <TrigonFigure index={index} zodiac={zodiac} size={size} label={t`Meetings of Jupiter and Saturn on the zodiac up to ${date}`}/>}
          </div>
          <div className="min-h-0 lg:overflow-y-auto lg:pe-2">
            <div className="lg:min-h-full lg:flex lg:flex-col lg:justify-center">
              <Meeting meeting={meetings[index]} next={meetings[index + 1]} instant={shown} zodiac={zodiac} clock={clock} onGo={goTo}/>
              <Ages index={index} zodiac={zodiac} onGo={goTo}/>
              <p className="mt-3 text-[11px] leading-relaxed text-slate-400">Jupiter overtakes Saturn once in about 20 years, each time about 117° back along the zodiac. Three meetings make almost a triangle, in signs of one element. The triangle turns slowly, and after two centuries or so it comes to the next element. {t`In this zodiac it is back in the same one after about ${TURN[zodiac]} years.`}</p>
              <p className="mt-2 text-[11px] leading-relaxed text-slate-400">Astrologers of Sasanian Iran and Baghdad read the rise and fall of dynasties from these meetings. Kepler drew the triangle in his book on the new star of 1604. An age is counted here from the first two meetings in a row in a new element.{' '}
                {SOURCES.map(([name, url], i) => <span key={url}>{i > 0 && ' · '}<a href={url} target="_blank" rel="noreferrer" className={LINK}>{name}</a></span>)}</p>
            </div>
          </div>
        </div>
        <div className="sticky bottom-0 bg-[#050b14] px-4 sm:px-6 pt-3 pb-3 sm:pb-4">
          <ElementAges play={play} zodiac={zodiac} text={date}/>
          <div className="mt-2 flex flex-wrap items-center justify-center gap-x-5 gap-y-1">
            <Choice name="Zodiac" options={ZODIACS} value={zodiac} onChange={setZodiac}/>
            {onPick && <button type="button" disabled={!play.moved} onClick={() => { onPick(Math.round(shown / 60000) * 60000); dialog.current.close() }}
              className="py-1.5 text-[11px] text-slate-200 underline underline-offset-2 hover:text-white disabled:opacity-40">Chart for this moment</button>}
          </div>
        </div>
      </div>
    </dialog>
  )
}

import { Suspense, lazy, useMemo } from 'react'
import { usePlay } from '../hooks/usePlay'
import { useSize } from '../hooks/useSize'
import { dateName, dateOf, dayName } from '../utils/calendar'
import { isEquinox } from '../utils/seasons'
import { dayLength, sunCorrection, sunOver } from '../utils/sunlight'
import { localTime, yearSpan } from '../utils/time'
import BesideWindow, { PICTURE } from './BesideWindow'
import PictureWindow from './PictureWindow'
import PlayBar from './PlayBar'
import { t } from '../i18n'

// The outlines of the land are large, so they are loaded only when they are needed.
const SeasonGlobe = lazy(() => import('./SeasonGlobe'))

const DAY = 86400000
const PLAY_TIME = 16000 // ms for a year
const TALL = 0.68 // of its width
const TITLE = 'Solstices and equinoxes'

const MEANINGS = {
  'March equinox': 'The edge of the night goes through both poles, so day and night are almost equal everywhere. From now on the north gets more light.',
  'June solstice': 'The north pole leans toward the Sun: the longest day of the year in the north, and the shortest in the south.',
  'September equinox': 'The edge of the night goes through both poles, so day and night are almost equal everywhere. From now on the south gets more light.',
  'December solstice': 'The south pole leans toward the Sun: the shortest day of the year in the north, and the longest in the south.',
}

function dayText(sun, place) {
  const minutes = dayLength(place.latitude, sun.latitude)
  const name = place.name.split(',')[0]
  if (!minutes) return t`${name}: the Sun does not rise on this day`
  if (minutes === 1440) return t`${name}: the Sun does not set on this day`
  return t`${name}: the day lasts ${t`${Math.floor(minutes / 60)} h ${minutes % 60} min`}`
}

const overheadText = sun => Math.abs(sun.latitude) < 0.1 ? t('The Sun is overhead at the equator')
  : t`The Sun is overhead at ${Math.abs(sun.latitude).toFixed(1)}° ${t(sun.latitude > 0 ? 'N@wind' : 'S@wind')}`.replace('° ', '°\u00a0')

/** The four points of the year, each to be chosen. `current` is the one that is there now. */
function Points({ points, current, disabled, onPick }) {
  return (
    <div role="group" aria-label={TITLE} className="mt-3 grid grid-cols-2 gap-1">
      {points.map(point => (
        <button key={point.name} type="button" disabled={disabled} aria-pressed={point === current} onClick={() => onPick(point)}
          className="px-2 py-1 rounded flex items-baseline gap-2 text-start text-slate-300 hover:bg-white/10 hover:text-slate-100 aria-pressed:bg-white/10 aria-pressed:text-white">
          <svg viewBox="0 0 10 9" aria-hidden="true" className="shrink-0 w-2 h-2"><path d="M1 1h8L5 8z" fill={isEquinox(point) ? 'none' : 'currentColor'} stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round"/></svg>
          <span className="min-w-0"><span className="block text-[11px]">{point.name}</span><span className="block text-[10px] text-slate-400">{point.date}</span></span>
        </button>
      ))}
    </div>
  )
}

function SeasonWindow({ points, instant, clock, place, correction, brightness, onClose }) {
  const { year } = dateOf(localTime(instant, clock))
  const { start, end } = yearSpan(year, clock)
  // Whole days from the chart, so that the Earth stands still while its axis swings round the year.
  const first = instant - Math.floor((instant - start) / DAY) * DAY
  const days = Math.floor((end - 1 - first) / DAY)
  const play = usePlay((instant - first) / DAY / days, PLAY_TIME)
  const day = Math.round(play.part * days)
  const at = first + day * DAY
  const sun = useMemo(() => sunOver(at, correction), [at, correction])
  const inYear = points.map(point => {
    const exact = Date.parse(point.exact_utc)
    // The nearest one can be in the year before or after, and in this one it is on almost the same day.
    const there = exact < start ? exact + 365.2422 * DAY : exact >= end ? exact - 365.2422 * DAY : exact
    const { month, day: number } = dateOf(localTime(there, clock))
    return { ...point, date: dayName(month, number), day: Math.min(days, Math.max(0, Math.round((there - first) / DAY))) }
  }).sort((a, b) => a.day - b.day)
  const current = inYear.find(point => Math.abs(point.day - day) < 1)
  const date = dateName(localTime(at, clock))
  return (
    <PictureWindow title={current?.name || TITLE} note={date} label={TITLE} room={330} brightness={brightness} onClose={onClose}>
      {size => <>
        <Suspense fallback={<div style={{ height: size * TALL }}/>}><SeasonGlobe tall={TALL} sun={sun} place={place} width={size} label={t`The Earth in the light of the Sun, ${date}`}/></Suspense>
        <PlayBar play={play} name="Play the year" label="Day of the year" text={date}/>
        <Points points={inYear} current={current} onPick={point => play.move(point.day / days)}/>
        <div className="mt-3 text-center text-[11px] leading-relaxed text-slate-300 min-h-[5.5em]">
          <p>{overheadText(sun)}</p>
          {place && <p>{dayText(sun, place)}</p>}
          <p className="text-slate-400" style={{ textWrap: 'balance' }}>{current ? MEANINGS[current.name] : 'The axis of the Earth always leans the same way, and the Sun lights it from another side in every season.'}</p>
        </div>
      </>}
    </PictureWindow>
  )
}

function SmallSeason({ brief, points, today, sun, instant, clock, place, disabled, onOpen, onHide, onPick }) {
  const [box, width, height] = useSize()
  const next = points.filter(({ exact_utc }) => Date.parse(exact_utc) > instant).sort((a, b) => Date.parse(a.exact_utc) - Date.parse(b.exact_utc))[0]
  return (
    <BesideWindow inRow title={today?.name || TITLE} more="Open the large picture" onOpen={onOpen} onHide={onHide}>
      <button ref={box} type="button" onClick={onOpen} title="Open the large picture" className={'block w-full rounded overflow-hidden bg-[#050b14] hover:brightness-110 ' + PICTURE} style={{ aspectRatio: 1 / TALL }}>
        <span className="absolute inset-0">{width > 0 && <Suspense fallback={null}><SeasonGlobe tall={height / width} sun={sun} place={place} width={width} label={t`The Earth in the light of the Sun, ${dateName(localTime(instant, clock))}`}/></Suspense>}</span>
      </button>
      <div className="mt-3 text-center text-[11px] leading-relaxed text-slate-300">
        <p>{today ? t`${today.date} · exact at ${today.time}` : next && t`Next: ${next.name}, ${next.date}`}</p>
        <p>{overheadText(sun)}</p>
        {place && <p>{dayText(sun, place)}</p>}
        {today && !brief && <p className="mt-1.5 text-slate-400" style={{ textWrap: 'balance' }}>{MEANINGS[today.name]}</p>}
      </div>
      <Points points={points} current={today} disabled={disabled} onPick={point => onPick(Date.parse(point.exact_utc))}/>
    </BesideWindow>
  )
}

/**
 * How the Sun lights the Earth on the day of the chart, for solstices and equinoxes: a small window beside the wheel, if it is `shown`, and a large one, if it is `open`,
 * where the year can run. `points` are from seasonPoints() and `today` the one on the day of the chart, if any. `place` is { name, latitude, longitude } or null.
 * A `brief` small one leaves out what the season means. `onPick(instant)` moves the chart to one of the four points.
 */
export default function SeasonOnEarth({ points, today, instant, clock, place, brightness, disabled, shown, brief, onHide, open, onOpenChange, onPick }) {
  const correction = useMemo(() => sunCorrection(points), [points])
  const sun = useMemo(() => sunOver(instant, correction), [instant, correction])
  return <>
    {shown && <SmallSeason brief={brief} points={points} today={today} sun={sun} instant={instant} clock={clock} place={place} disabled={disabled} onOpen={() => onOpenChange(true)} onHide={onHide} onPick={onPick}/>}
    {open && <SeasonWindow points={points} instant={instant} clock={clock} place={place} correction={correction} brightness={brightness} onClose={() => onOpenChange(false)}/>}
  </>
}

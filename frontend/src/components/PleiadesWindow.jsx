import { useEffect, useRef, useState } from 'react'
import { usePlay } from '../hooks/usePlay'
import { useAnswers } from '../hooks/useSkies'
import { t } from '../i18n'
import { neutralPart } from '../utils/brightness'
import { FIRST_YEAR, LAST_YEAR, dateOf, yearName } from '../utils/calendar'
import { PEOPLES, TURNS, daysOfYear, nameOfDay, placeKey } from '../utils/pleiadesYear'
import { inRange, localTime, moveTime } from '../utils/time'
import PlayBar from './PlayBar'
import PleiadesDial from './PleiadesDial'

const PLAY_TIME = 45000 // ms for all the 7000 years
const NOW = new Date().getFullYear()
const NEAR_NOW = 60 // years within which the rings of today would only cover the days
const LINK = 'underline underline-offset-2 hover:text-white'
const partOf = year => (year - FIRST_YEAR) / (LAST_YEAR - FIRST_YEAR)

/**
 * The year of the Pleiades in any age, at the place of the chart or of a people that kept time by them. `load(key)` asks the server, see pleiades.py.
 * `onPick(instant)` moves the chart to the same day of the year that is shown.
 */
export default function PleiadesWindow({ instant, place: chartPlace, clock, brightness, load, onPick, onClose }) {
  const dialog = useRef(null)
  const chartYear = dateOf(localTime(instant, clock)).year
  const [people, setPeople] = useState(null)
  const [set, setSet] = useState({ part: partOf(chartYear), year: chartYear }) // the slider is coarser than a year
  const play = usePlay(set.part, PLAY_TIME)
  const year = play.part === set.part ? set.year : Math.round((FIRST_YEAR + play.part * (LAST_YEAR - FIRST_YEAR)) / 10) * 10
  const answers = useAnswers(load)
  const place = people || chartPlace
  const key = placeKey(place)
  const years = answers.of(key)

  useEffect(() => { dialog.current.showModal() }, [])
  useEffect(() => { answers.want(key) }, [key])

  function goTo(next) {
    setSet({ part: partOf(next), year: next })
    play.move(partOf(next))
  }
  function choose(next) {
    setPeople(next)
    goTo(next ? next.year : chartYear)
  }

  const shown = years && daysOfYear(years, year)
  const today = years && Math.abs(year - NOW) > NEAR_NOW ? daysOfYear(years, NOW) : null
  const where = people ? people.where : chartPlace.name.split(',')[0]
  const text = yearName(year)
  const target = moveTime(instant, 'year', year - chartYear, clock)
  const row = (value, name, isOn, onClick) => (
    <li key={value}>
      <button type="button" aria-pressed={isOn} onClick={onClick} className="px-2.5 py-1 rounded-full border border-slate-500/50 text-[12px] text-slate-300 hover:bg-white/10 aria-pressed:bg-slate-300/25 aria-pressed:text-white">{name}</button>
    </li>
  )

  return (
    <dialog ref={dialog} aria-label="Year of the Pleiades" onClose={onClose} style={{ ...neutralPart(brightness), width: '100vw', height: '100dvh' }}
      className="m-0 p-0 max-w-none max-h-none border-0 bg-[#03070d] text-slate-100 overflow-y-auto">
      <div className="min-h-full lg:h-full flex flex-col">
        <div className="p-4 sm:p-6 pb-2 sm:pb-2 flex items-start justify-between gap-4">
          <div>
            <h2 className="text-[17px] sm:text-xl tracking-[0.18em] uppercase">Year of the Pleiades</h2>
            <p className="mt-1 text-[12px] tabular-nums text-slate-200">{t(where)} · {text}</p>
          </div>
          <button type="button" onClick={() => dialog.current.close()} aria-label="Close" className="window-close -m-2 p-3 text-slate-200 hover:text-white">
            <svg viewBox="0 0 12 12" aria-hidden="true" className="w-4 h-4"><path d="M1 1l10 10M11 1L1 11" stroke="currentColor" strokeWidth="1.2"/></svg>
          </button>
        </div>
        <div className="flex-1 min-h-0 grid grid-cols-1 gap-5 lg:gap-8 px-4 sm:px-6 lg:grid-cols-[minmax(0,1fr)_23rem]">
          <div className="relative min-h-0 min-w-0 w-full max-w-[40rem] lg:max-w-none mx-auto aspect-square lg:aspect-auto">
            {shown && <PleiadesDial days={shown} now={today} uses={people?.uses} irish={!people || people.irish} year={text}
              note={shown.hidden === null ? '' : t`Hidden for ${shown.hidden} nights`} label={t`The year of the Pleiades, ${t(where)}, ${text}`}/>}
            {!shown && <div role="status" className="absolute inset-0 flex flex-col items-center justify-center gap-3 px-6 text-center text-[12px] text-slate-200">
              {answers.failed ? <>Could not load these days.<button type="button" onClick={() => answers.want(key)} className={LINK}>Try again</button></> : 'Calculating…'}
            </div>}
          </div>
          <div className="min-h-0 lg:overflow-y-auto lg:pe-2">
            <div className="lg:min-h-full lg:flex lg:flex-col lg:justify-center">
              <ul aria-label="Peoples" className="flex flex-wrap gap-1.5">
                {row('own', chartPlace.name.split(',')[0], !people, () => choose(null))}
                {PEOPLES.map(item => row(item.id, item.name, people === item, () => choose(item)))}
              </ul>
              <div className="mt-4 lg:min-h-[11rem] text-[12px] leading-relaxed text-slate-300">
                {people ? <>
                  <p>{people.text}</p>
                  <p className="mt-2 text-[10px] text-slate-400">{people.sources.map(([name, url], i) => <span key={url}>{i > 0 && ' · '}<a href={url} target="_blank" rel="noreferrer" className={LINK}>{name}</a></span>)}</p>
                </> : <>
                  <p>Every year the Sun hides the Pleiades for some weeks. That is the gap in the golden circle. Then they are seen again before sunrise, and many peoples began a season or a year with that morning.</p>
                  <p className="mt-2">Let the ages go by: the days move on by one in about 70 years, because the axis of the Earth slowly swings round. The white marks are the four feasts of the Irish year. They stay.</p>
                </>}
              </div>
              {shown && <table className="mt-3 w-full text-[12px] tabular-nums">
                <thead><tr className="text-[10px] text-slate-400"><th className="font-normal"/><th className="w-20 pb-1 font-normal text-end">{text}</th>{today && <th className="w-20 pb-1 font-normal text-end">Now ○</th>}</tr></thead>
                <tbody>{TURNS.map(({ key: turn, name, hint }) => (
                  <tr key={turn} title={hint}>
                    <th className="py-0.5 font-normal text-start text-slate-400">{name}</th>
                    <td className="text-end text-slate-100">{shown[turn] === null ? '—' : nameOfDay(shown[turn])}</td>
                    {today && <td className="text-end text-slate-400">{today[turn] === null ? '—' : nameOfDay(today[turn])}</td>}
                  </tr>
                ))}
                <tr title="How high they are above the horizon then">
                  <th className="py-0.5 font-normal text-start text-slate-400">Height at midnight</th>
                  <td className="text-end text-slate-100">{Math.round(shown.height)}°</td>
                  {today && <td className="text-end text-slate-400">{Math.round(today.height)}°</td>}
                </tr></tbody>
              </table>}
              {shown?.rising === null && <p className="mt-2 text-[11px] text-slate-300">So far north the light nights hide them in summer, and the other days cannot be told.</p>}
              <p className="mt-3 text-[10px] leading-relaxed text-slate-500">All days are in the calendar of today, also those of old times. Mornings and evenings are reckoned for a clear sky without the Moon and can be some days off.</p>
            </div>
          </div>
        </div>
        <div className="sticky bottom-0 bg-[#03070d]/95 max-sm:bg-[#03070d] px-3 sm:px-6 pt-1 pb-3 sm:pb-4">
          <PlayBar play={play} disabled={!years} name="Let the ages go by" label="Year" text={text}/>
          <div className="mt-2 flex justify-center">
            <button type="button" disabled={year === chartYear || !inRange(target)} onClick={() => { onPick(target); dialog.current.close() }}
              className="py-1.5 text-[11px] text-slate-200 underline underline-offset-2 hover:text-white disabled:opacity-40">Chart for this year</button>
          </div>
        </div>
      </div>
    </dialog>
  )
}

import { Fragment, useEffect, useRef, useState } from 'react'
import { usePhone } from '../hooks/usePhone'
import { neutral, neutralPart } from '../utils/brightness'
import { dateOf, yearName } from '../utils/calendar'
import { DAISAKKAI, GREAT_AGE, ROUND, ageIn, loadSex, phaseIn, saveSex, starOf, yakudoshiAt } from '../utils/japaneseYears'
import { inRange, localTime, moveTime } from '../utils/time'
import { ANIMALS, nameOfYear } from '../utils/yearAnimals'
import { t } from '../i18n'
import BesideWindow, { PICTURE } from './BesideWindow'
import Choice from './Choice'

const DAY = 86400000
const ROWS = 8 // rounds of twelve years
const SEXES = [{ value: 'female', label: 'Women' }, { value: 'male', label: 'Men@people' }]
const GRID = 'grid grid-cols-[3.4rem_repeat(12,minmax(0,1fr))]'
const LINK = 'underline underline-offset-2 hover:text-white'
const [RED, GOLD] = ['224,96,84', '227,192,105']
const SOURCES = [
  { name: 'Yakudoshi, Wikipedia', url: 'https://en.wikipedia.org/wiki/Yakudoshi' },
  { name: 'ALSOK', url: 'https://www.alsok.co.jp/person/recommend/2300/' },
  { name: '六星占術, senjutsu.jp', url: 'https://www.senjutsu.jp/labo_6sei/hayamihyou' },
]

const HEAVY = {
  shadow: 'Daisakkai, the first year: shadow.',
  halt: 'Daisakkai, the second and deepest year: halt.',
  decline: 'Daisakkai, the third year: decline.',
  disorder: 'Chusakkai, a middling heavy year: disorder.',
  weakness: 'Shosakkai, a slightly heavy year: weakness.',
}
const LIGHT = {
  seed: 'A light year of the star: seed.', growth: 'A light year of the star: green growth.', flower: 'A light year of the star: flower.', achievement: 'A light year of the star: achievement.',
  reunion: 'A light year of the star: reunion.', wealth: 'A light year of the star: wealth.', stability: 'A light year of the star: stability.',
}

// What a dangerous age is called, and what is told about it.
function aboutAge({ part, age }, sex) {
  if (part === 'before') return [t`Maeyaku, the year before the dangerous age of ${age}.`]
  if (part === 'after') return [t`Atoyaku, the year after the dangerous age of ${age}.`]
  return [
    age === GREAT_AGE[sex] ? t`Yakudoshi at ${age}, the most dangerous age of all.` : t`Yakudoshi, the dangerous age of ${age}.`,
    age === 42 && t('In Japanese 42 can be read as “to death”, shi-ni.'),
    age === 33 && t('In Japanese 33 can be read as “dreadful”, sanzan.'),
    age === 61 && sex === 'female' && t('Not everywhere is 61 counted for women.'),
  ].filter(Boolean)
}

const frame = (yaku, sex, brightness) => !yaku ? undefined
  : `inset 0 0 0 ${yaku.part !== 'main' ? 1 : yaku.age === GREAT_AGE[sex] ? 3 : 2}px ${neutral(`rgba(${GOLD},${yaku.part === 'main' ? 1 : 0.55})`, brightness)}`
const ground = (phase, brightness) => DAISAKKAI.includes(phase) ? neutral(`rgba(${RED},${phase === 'halt' ? 0.55 : 0.3})`, brightness) : undefined

/**
 * The heavy years of a life by the ways of Japan. Twelve years stand in a row, so that daisakkai is always in the same columns. `birth` is { instant, clock },
 * `day` the instant of the wheel around a birth chart, or null, and `onPick(instant)` moves the chart to the same day of another year.
 */
function JapaneseYears({ birth, day, brightness, disabled, onPick, className = '' }) {
  const [sex, setSex] = useState(loadSex)
  const [picked, setPicked] = useState(null)
  const telling = useRef(null)
  const phone = usePhone()
  const local = localTime(birth.instant, birth.clock)
  const birthYear = dateOf(local).year
  const lastYear = birthYear + ROWS * ROUND - 1
  const yearNow = dateOf(localTime(day ?? Date.now(), birth.clock)).year
  const isIn = yearNow >= birthYear && yearNow <= lastYear
  useEffect(() => setPicked(null), [yearNow, birthYear])
  useEffect(() => { if (picked !== null) telling.current.scrollIntoView({ block: 'nearest' }) }, [picked]) // on a phone it is below the edge
  const chosen = picked ?? (isIn ? yearNow : birthYear)

  const isUnfolded = phone && picked !== null // under its row, as there is not room for the table and the words together

  const star = starOf(local, birthYear)
  const about = year => {
    const age = ageIn(year, birthYear)
    const yaku = yakudoshiAt(age, sex)
    const phase = phaseIn(year, star)
    return { age, yaku, phase, lines: [...(yaku ? aboutAge(yaku, sex) : []), t(HEAVY[phase] || LIGHT[phase])] }
  }
  const told = about(chosen)
  const target = moveTime(birth.instant, 'year', chosen - birthYear, birth.clock)
  const animalOf = year => ANIMALS[nameOfYear(year).animal]
  const isToday = day === null && Math.abs(birth.instant - Date.now()) < DAY
  const words = (
    <div ref={telling} dir={isUnfolded ? document.documentElement.dir || 'ltr' : undefined} aria-live="polite" className={(isUnfolded ? 'my-1.5' : 'mt-3') + ' px-3 py-2 rounded bg-white/[0.05] text-[11px] leading-snug text-slate-300'}>
      <p className="text-[12px] text-slate-100">{yearName(chosen)} · {t(animalOf(chosen).name)} · {t`age ${told.age}`}</p>
      {told.lines.map(line => <p key={line} className="mt-1">{line}</p>)}
      {inRange(target) && <button type="button" disabled={disabled} onClick={() => onPick(target)} className={'mt-1 py-1 text-slate-200 disabled:opacity-40 ' + LINK}>Chart for the birthday of this year</button>}
    </div>
  )
  const sample = 'inline-block w-4 h-3 me-1.5 align-[-1px] rounded-[2px]'

  return (
    <div className={className}>
      {isToday && <p className="mb-2 text-[11px] leading-snug text-amber-200">Enter the birth date and place at the top, then press Calculate</p>}
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 mb-3">
        <Choice name="Whose ages" options={SEXES} value={sex} onChange={value => { setSex(value); saveSex(value) }}/>
        <p className="text-[11px] text-slate-400">Star of birth <span className="text-slate-100">{t(star.star)} {star.isPlus ? '+' : '−'}</span></p>
      </div>
      <div dir="ltr">
        <div aria-hidden="true" className={GRID + ' pb-1 text-center text-[11px] text-slate-400'}>
          <span/>
          {Array.from({ length: ROUND }, (_, i) => <span key={i} title={t(animalOf(birthYear + i).name)}>{animalOf(birthYear + i).chinese}</span>)}
        </div>
        {Array.from({ length: ROWS }, (_, row) => birthYear + row * ROUND).map(first => (
          <Fragment key={first}>
          <div className={GRID + ' items-center'}>
            <span className="text-[10px] tabular-nums text-slate-400 whitespace-nowrap">{yearName(first)}</span>
            {Array.from({ length: ROUND }, (_, i) => first + i).map(year => {
              const { age, yaku, phase, lines } = about(year)
              return (
                <button key={year} type="button" aria-pressed={year === chosen} onClick={() => setPicked(phone && picked === year ? null : year)} title={yearName(year)}
                  aria-label={[yearName(year), t`age ${age}`, ...lines].join('. ')} aria-current={year === yearNow ? 'date' : undefined}
                  className="h-7 max-sm:h-8 text-[11px] tabular-nums text-slate-300 hover:text-white hover:brightness-125 aria-pressed:text-white aria-pressed:underline underline-offset-4 aria-[current]:font-bold aria-[current]:text-white"
                  style={{ background: ground(phase, brightness), boxShadow: frame(yaku, sex, brightness) }}>{age}</button>
              )
            })}
          </div>
          {isUnfolded && chosen >= first && chosen < first + ROUND && words}
          </Fragment>
        ))}
      </div>
      <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[10px] text-slate-300">
        <li><span aria-hidden="true" className={sample} style={{ background: ground('halt', brightness) }}/>Daisakkai, three heavy years</li>
        <li><span aria-hidden="true" className={sample} style={{ boxShadow: frame({ part: 'main' }, sex, brightness) }}/>Yakudoshi, a dangerous age</li>
        <li><span aria-hidden="true" className={sample} style={{ boxShadow: frame({ part: 'before' }, sex, brightness) }}/>The year before and after it</li>
      </ul>
      {!isUnfolded && words}
      <div className="mt-3 space-y-1.5 text-[10px] leading-snug text-slate-400">
        <p>The numbers are ages by the old count of Japan: one at birth, and one more with every New Year.</p>
        <p>Yakudoshi are the ages that have long been feared in Japan. In such years people go to a shrine to be purified.</p>
        <p>Daisakkai is from the Six-Star Astrology of Kazuko Hosoki and comes back every twelve years. The day of birth in a count of sixty days gives one of six stars, and the animal of the year gives plus or minus.</p>
        {star.isOwnYear && <p className="text-slate-300">This birth is reigo, a special kind of its star: the year of birth is itself a year of halt.</p>}
        <p>{SOURCES.map(({ name, url }, i) => <span key={url}>{i > 0 && ' · '}<a href={url} target="_blank" rel="noreferrer" className={LINK}>{name}</a></span>)}</p>
      </div>
    </div>
  )
}

const titleFor = ({ name }) => name ? t`Japanese years · ${name}` : 'Japanese years'

/** In the small window beside the wheel. */
export function JapaneseYearsBeside({ onOpen, onHide, ...rest }) {
  return (
    <BesideWindow title={titleFor(rest.birth)} label="Japanese years" more="Open large" onOpen={onOpen} onHide={onHide}>
      <JapaneseYears {...rest} className={PICTURE + 'overflow-y-auto'}/>
    </BesideWindow>
  )
}

/** Over the page. A year that is chosen for the chart closes it. */
export function JapaneseYearsWindow({ onPick, onClose, ...rest }) {
  const dialog = useRef(null)
  useEffect(() => dialog.current.showModal(), [])
  const close = () => dialog.current.close()
  return (
    <dialog ref={dialog} aria-label="Japanese years" onClose={onClose} onClick={event => { if (event.target === dialog.current) close() }} style={neutralPart(rest.brightness)}
      className="m-auto p-0 w-[42rem] max-w-[calc(100vw-1.5rem)] max-h-[calc(100dvh-1.5rem)] rounded border border-white/15 bg-[#050b14] text-start text-slate-100 backdrop:bg-black/70">
      <div className="p-4 flex flex-col max-h-[calc(100dvh-1.75rem)] max-sm:h-full max-sm:max-h-full">
        <div className="flex items-start justify-between gap-4 mb-3">
          <h2 className="text-[13px] tracking-[0.12em] uppercase">{titleFor(rest.birth)}</h2>
          <button type="button" onClick={close} aria-label="Close" className="window-close -m-2 p-2 text-slate-400 hover:text-slate-100">
            <svg viewBox="0 0 12 12" aria-hidden="true" className="w-3.5 h-3.5"><path d="M1 1l10 10M11 1L1 11" stroke="currentColor" strokeWidth="1.3"/></svg>
          </button>
        </div>
        <JapaneseYears {...rest} onPick={instant => { onPick(instant); close() }} className="min-h-0 overflow-y-auto"/>
      </div>
    </dialog>
  )
}

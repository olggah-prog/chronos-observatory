import { useEffect, useMemo, useRef, useState } from 'react'
import { neutralPart } from '../utils/brightness'
import { clockError, clockOf, dateName } from '../utils/calendar'
import {
  GRAHAS, HOUSE_MEANINGS, SIGNS, SIGN_SANSKRIT, degreeText, dignityOf, greatPeriods, houseIn, loadStyle, looksAt, lordOf, nakshatraOf, ninthOf, partAt, partsOf,
  saveStyle, signOf, signsRuledBy, yearsOff,
} from '../utils/jyotish'
import { inRange, localTime } from '../utils/time'
import Choice from './Choice'
import DashaBands from './DashaBands'
import JyotishChart from './JyotishChart'
import { t } from '../i18n'

const DAY = 86400000
const PLAY_DAY = 200 // ms for a day
const CHUNK = 64 // days that are asked for at once
const NO_BODIES = []

const STYLES = [
  { value: 'north', label: t('North@india'), hint: 'Northern India: the first house is always at the top in the middle' },
  { value: 'south', label: t('South@india'), hint: 'Southern India: each sign has its own place, Aries is in the upper row' },
]
const CHARTS = hasTime => [
  { value: 'rashi', label: 'Signs', hint: 'Rashi, the main chart: each house is a whole sign' },
  { value: 'navamsha', label: 'Ninths', hint: hasTime ? 'Navamsha, the ninth parts of the signs: the second chart, looked at for marriage and for the strength of the planets' : 'Not without the hour of birth', disabled: !hasTime },
]
const COUNTS = hasAscendant => [
  { value: 'asc', label: 'Ascendant', hint: hasAscendant ? 'The sign that was rising is the first house' : 'Not without the hour and the place of birth', disabled: !hasAscendant },
  { value: 'moon', label: 'Moon', hint: 'The sign of the Moon is the first house, which is a custom of its own in India' },
]

const nameOf = name => ({ NNode: 'Rahu', SNode: 'Ketu' }[name] || name)
const listed = items => items.map(item => t(String(item))).join(', ')
const signText = sign => `${t(SIGNS[sign])} (${t(SIGN_SANSKRIT[sign])})`

/** The planets of the days around `instant`: it asks for many days at once, and only for the latest that is wanted. */
function useDays(load, anchor, instant) {
  const chunks = useRef(new Map())
  const wanted = useRef(null)
  const isAsking = useRef(false)
  const last = useRef(null)
  const [, setLoaded] = useState(0)
  const number = Math.round((instant - anchor) / DAY)
  const chunk = Math.floor(number / CHUNK)

  async function ask() {
    if (isAsking.current) return
    isAsking.current = true
    while (wanted.current !== null) {
      const next = wanted.current
      wanted.current = null
      if (chunks.current.has(next)) continue
      const answer = await load(anchor + next * CHUNK * DAY, CHUNK).catch(() => null)
      if (answer) chunks.current.set(next, answer)
      setLoaded(count => count + 1)
    }
    isAsking.current = false
  }
  useEffect(() => { wanted.current = chunk; ask() }, [chunk])
  // The next days are there before they are needed.
  const isLate = number - chunk * CHUNK > CHUNK / 2
  useEffect(() => { if (isLate && wanted.current === null) { wanted.current = chunk + 1; ask() } }, [chunk, isLate])

  const found = chunks.current.get(chunk)
  if (found) {
    const row = number - chunk * CHUNK
    last.current = found.names.map((name, i) => ({ name, longitude: found.days[row][i], backwards: Boolean(found.backwards[row][i]) }))
  }
  return { bodies: last.current, isReady: Boolean(found), isThere: next => chunks.current.has(Math.floor(Math.round((next - anchor) / DAY) / CHUNK)) }
}

/**
 * The chart in the manner of Jyotish, with the periods of the planets. `birth` is { instant, clock, name, latitude, longitude, hasTime, hasPlace }, and `day` the
 * instant of the transits, or null. `nakshatras` are the 27 of the cosmogram, for their names. `load(birth)` and `loadDays(from, days)` ask jyotish.py.
 * `onPick(instant)` shows the planets of that day around the birth chart on the wheel.
 */
export default function JyotishWindow({ birth, day, nakshatras, brightness, load, loadDays, onPick, onClose }) {
  const dialog = useRef(null)
  const [chart, setChart] = useState(null)
  const [failed, setFailed] = useState(false)
  const [style, setStyle] = useState(loadStyle)
  const [division, setDivision] = useState('rashi')
  const hasAscendant = birth.hasTime && birth.hasPlace
  const [from, setFrom] = useState(hasAscendant ? 'asc' : 'moon')
  const [playing, setPlaying] = useState(false)
  const [chosen, setChosen] = useState(null)
  // It opens with the day of the transits or the present one, if the periods reach so far, and else with the birth.
  const [start] = useState(() => {
    const wanted = day ?? Date.now()
    return wanted > birth.instant && wanted - birth.instant < 100 * 365.25 * DAY ? wanted : birth.instant
  })
  const [instant, setInstant] = useState(start)

  function ask() {
    setFailed(false)
    load(birth).then(setChart, () => setFailed(true))
  }
  useEffect(() => {
    dialog.current.showModal()
    dialog.current.focus() // not the first button, which would be framed
    ask()
  }, [])

  const great = useMemo(() => chart && greatPeriods(birth.instant, chart.dasha), [chart])
  const last = great && great.at(-1).end - 1
  const levels = useMemo(() => {
    if (!great) return null
    const found = [{ parts: great, now: partAt(great, instant) }]
    for (let i = 0; i < 2; i++) {
      const parts = partsOf(found[i].now)
      found.push({ parts, now: partAt(parts, instant) })
    }
    return found
  }, [great, instant])

  const days = useDays(loadDays, start, instant)
  const goTo = next => { setPlaying(false); move(next) }
  // Whole days from the beginning, so that the hour stays the same. The birth itself can always be reached.
  function move(next) {
    const whole = start + Math.round((next - start) / DAY) * DAY
    const at = whole <= birth.instant ? birth.instant : Math.min(whole, last)
    if (inRange(at)) setInstant(at)
  }

  const now = useRef({})
  now.current = { instant, days, last }
  useEffect(() => {
    if (!playing) return
    const timer = setInterval(() => {
      const { instant: at, days: { isThere }, last: end } = now.current
      if (at + DAY > end || !inRange(at + DAY)) return setPlaying(false)
      if (isThere(at + DAY)) setInstant(at + DAY)
    }, PLAY_DAY)
    return () => clearInterval(timer)
  }, [playing])

  const isNinths = division === 'navamsha'
  const signIn = isNinths ? ninthOf : signOf
  const grahas = chart?.grahas
  const moon = grahas?.[1]
  const first = chart && signIn(from === 'asc' ? chart.ascendant : moon.longitude)
  const houseOf = longitude => houseIn(signIn(longitude), first)
  const inside = useMemo(() => !chart ? NO_BODIES : [
    ...(hasAscendant ? [{ key: 'part:asc', name: 'ASC', longitude: chart.ascendant }] : []),
    // The nodes always go backwards, so they are not marked, as on the wheel.
    ...grahas.map(({ name, longitude, speed }) => ({ key: `body:${name}`, name, longitude, backwards: speed < 0 && !name.endsWith('Node') })),
  ].map(body => ({ ...body, sign: signIn(body.longitude) })), [chart, division])
  const isMoved = instant - birth.instant >= DAY
  const outside = isMoved && !isNinths && days.bodies
    ? days.bodies.map(({ name, longitude, backwards }) => ({ key: `day:${name}`, name, longitude, sign: signOf(longitude), backwards: backwards && !name.endsWith('Node') }))
    : NO_BODIES
  const elongationOf = bodies => bodies && ((bodies[1].longitude - bodies[0].longitude) % 360 + 360) % 360

  const [kind, value] = chosen?.split(':') || []
  const pointed = (kind === 'body' && inside.find(({ name }) => name === value)) || (kind === 'day' && outside.find(({ name }) => name === value)) || null
  const lit = pointed && !isNinths ? looksAt(pointed.name, pointed.sign) : NO_BODIES
  const choose = key => setChosen(before => before === key ? null : key)
  // With other squares or houses the chosen house or day planet can be gone.
  const change = set => next => { set(next); if (kind !== 'part') setChosen(null) }

  const local = localTime(instant, birth.clock)
  const birthLocal = localTime(birth.instant, birth.clock)
  const dateAt = at => dateName(localTime(at, birth.clock))
  const hoursOff = birth.hasTime ? clockError(birthLocal) : 12
  const off = moon ? yearsOff(moon, hoursOff) : 0
  const offText = off >= 0.2 && t`${birth.hasTime ? 'The clock time of so long ago is not certain' : 'The hour of birth is not known'}, so the periods can begin up to ${off < 1 ? off.toFixed(1) : Math.round(off)} years earlier or later.`
  const names = longitude => {
    const { index, pada, lord } = nakshatraOf(longitude)
    return { ...nakshatras[index], pada, lord }
  }
  const housesRuled = name => signsRuledBy(name).map(sign => houseIn(sign, first)).sort((a, b) => a - b)

  function readings() {
    const born = names(moon.longitude)
    const ascendant = hasAscendant && chart.ascendant
    const zodiacAt = (chart.ayanamsha + 180) % 360 - 180
    return [
      {
        part: 'asc', name: 'Ascendant, Lagna', value: hasAscendant ? `${t(SIGNS[signOf(ascendant)])} ${degreeText(ascendant)}` : 'Not known', hint: 'The sign that was rising',
        lines: hasAscendant ? [
          t`${signText(signOf(ascendant))}, nakshatra ${names(ascendant).name}. Its lord is ${lordOf(signOf(ascendant))}.`,
          'The whole sign that was rising in the east is the first house, and the next sign is the second. So a house never begins in the middle of a sign.',
          'Houses can also be counted from the Moon. In India both are looked at.',
        ] : ['The rising sign changes every two hours, so the hour and the place of birth are needed for it. The houses are counted from the Moon here, which is a custom of its own in India.'],
      },
      {
        part: 'moon', name: 'Nakshatra of the Moon', value: t`${born.name}, quarter ${born.pada}`, hint: 'The star house of the birth',
        lines: [
          t`${born.sanskrit}. Its deity: ${born.deity}. Its lord is ${nameOf(born.lord)}.`,
          'The Moon passes one of the 27 nakshatras in about a day. In India the nakshatra of the birth matters as much as the sign of the Sun does in the West.',
          'Its lord also rules the first period of the life.',
          !birth.hasTime && 'The hour of birth is not known, so the Moon can be up to 7° away, in the nakshatra before or after.',
        ],
      },
      {
        part: 'dasha', name: 'Period on this day', value: levels.map(({ now: { lord } }) => t(nameOf(lord))).join(' · '), hint: t`until ${dateAt(levels[1].now.end)}`,
        lines: [
          'Vimshottari: a circle of 120 years in which nine planets rule one after another, from 6 to 20 years each. Where the Moon stood in its nakshatra says how much of the first period was left at birth.',
          'Every period is divided among the nine in the same way, and each part again. The three lines below show this. Pull along them to go through the years.',
          'A year is counted as 365.25 days here. Some schools count 360, and their dates differ.',
          offText,
        ],
      },
      {
        part: 'zodiac', name: 'Zodiac', value: t`Lahiri, ${zodiacAt.toFixed(2)}°`, hint: 'Counted from the stars, as in India',
        lines: [
          t`The zodiac of the Indian state calendar, tied to the star Chitra, our Spica. It begins ${Math.abs(zodiacAt).toFixed(2)}° ${zodiacAt < 0 ? 'before' : 'after'} the spring point.`,
          t`The sidereal zodiac of the wheel, Fagan / Bradley, begins ${chart.behind_fagan_bradley.toFixed(2)}° later still. So all planets have ${chart.behind_fagan_bradley.toFixed(2)}° more here, and one at the end of a sign can be in the next sign.`,
        ],
      },
      {
        part: 'nakshatras', name: 'Nakshatras', value: 'From 0° Aries', hint: 'Not quite those of the wheel',
        lines: [
          '27 equal parts of 13°20′, beginning with Ashvini at 0° Aries. Each has four quarters. This is how they are counted in India today.',
          t`The ring of nakshatras on the wheel is older: it is counted from a star, beta Delphini, as in the Vedanga Jyotisha. With equal parts it lies ${Math.abs(chart.ring_shift).toFixed(2)}° ${chart.ring_shift < 0 ? 'before' : 'after'} this one, so near an edge the two can differ.`,
        ],
      },
      {
        part: 'grahas', name: 'Planets', value: 'Nine grahas', hint: 'The seven that are seen, and two nodes',
        lines: [
          'The Sun, the Moon, five planets, and the lunar nodes Rahu and Ketu, where eclipses happen. Uranus, Neptune and Pluto cannot be seen with the naked eye and are not part of the tradition.',
          'Aspects go from house to house, not by degrees. Every planet looks at the seventh house from itself, Mars also at the 4th and 8th, Jupiter at the 5th and 9th, Saturn at the 3rd and 10th. Choose a planet and these houses are lighted.',
        ],
      },
    ]
  }

  function aboutGraha({ name, longitude, sign, backwards }, ofDay) {
    const { sanskrit, means } = GRAHAS[name]
    const own = names(longitude)
    const ruled = housesRuled(name)
    const looks = lit.map(at => houseIn(at, first))
    return {
      name: ofDay ? t`${nameOf(name)} on this day` : nameOf(name),
      under: name.endsWith('Node') ? t`${name === 'NNode' ? 'North lunar node' : 'South lunar node'} · ${means}` : `${t(sanskrit)} · ${t(means)}`,
      lines: isNinths ? [
        t`In the ninths: ${signText(sign)}, house ${houseIn(sign, first)}.`,
        t`In the signs: ${signText(signOf(longitude))} ${degreeText(longitude)}.`,
        signOf(longitude) === sign && 'The same sign in both charts, vargottama, which makes a planet strong.',
        dignityOf(name, sign),
      ] : [
        ofDay ? t`${signText(sign)}, passing through house ${houseIn(sign, first)} of the birth chart.` : t`${signText(sign)} ${degreeText(longitude)}, house ${houseIn(sign, first)}.`,
        t`House ${houseIn(sign, first)}: ${HOUSE_MEANINGS[houseIn(sign, first) - 1]}.`,
        t`Nakshatra ${own.name}, quarter ${own.pada}. Its lord is ${nameOf(own.lord)}.`,
        dignityOf(name, sign),
        backwards && 'Retrograde',
        ruled.length > 0 && !ofDay && (ruled.length > 1 ? t`Rules houses ${ruled.join(', ')}.` : t`Rules house ${ruled[0]}.`),
        looks.length > 0 && (looks.length > 1 ? t`Looks at houses ${looks.join(', ')}. They are lighted.` : t`Looks at house ${looks[0]}. It is lighted.`),
      ],
    }
  }

  function aboutHouse(house) {
    const sign = (first + house - 1) % 12
    const lord = lordOf(sign)
    const within = bodies => bodies.filter(body => body.sign === sign && body.name !== 'ASC').map(({ name }) => nameOf(name))
    const [born, passing] = [within(inside), within(outside)]
    return {
      name: t`House ${house}`, under: HOUSE_MEANINGS[house - 1],
      lines: [
        `${signText(sign)}.`,
        t`Its lord is ${lord}, in house ${houseOf(grahas.find(({ name }) => name === lord).longitude)}.`,
        born.length ? t`Here at birth: ${listed(born)}.` : 'No planet was here at birth. Then the house is judged by its lord.',
        passing.length > 0 && t`On this day: ${listed(passing)}.`,
      ],
    }
  }

  function aboutPeriod(level) {
    const { now: { lord, start: began, end } } = levels[level]
    const { longitude } = grahas.find(({ name }) => name === lord)
    const ruled = housesRuled(lord)
    return {
      name: level ? t`Part of a period: ${nameOf(lord)}` : t`Period: ${nameOf(lord)}`, under: t`${dateAt(began)} to ${dateAt(end)}`,
      lines: [
        level > 0 && t`Within the period: ${levels.slice(0, level).map(({ now: { lord: above } }) => t(nameOf(above))).join(' · ')}.`,
        t`Its themes: ${GRAHAS[lord].means}.`,
        t`Its place at birth: ${SIGNS[signOf(longitude)]}, house ${houseIn(signOf(longitude), signFirst)}: ${HOUSE_MEANINGS[houseIn(signOf(longitude), signFirst) - 1]}.`,
        !isNinths && ruled.length > 0 && t`It also brings up what it rules: ${ruled.map(house => t`house ${house}, ${HOUSE_MEANINGS[house - 1]}`).join('; ')}.`,
        began < birth.instant && 'It had begun before the birth, by the place of the Moon.',
        offText,
      ],
    }
  }
  // Periods are read from the main chart, whichever is shown.
  const signFirst = chart && signOf(from === 'asc' ? chart.ascendant : moon.longitude)

  const rows = levels && readings()
  const told = !rows || !chosen ? null
    : pointed ? aboutGraha(pointed, kind === 'day')
      : kind === 'house' ? aboutHouse(Number(value))
        : kind === 'period' ? aboutPeriod(Number(value))
          : rows.find(({ part }) => part === value) || null

  const button = 'h-9 shrink-0 flex items-center justify-center rounded-full border border-slate-500/60 text-slate-100 hover:bg-white/10 disabled:opacity-40 '
  const link = 'py-1.5 text-[11px] text-slate-200 underline underline-offset-2 hover:text-white disabled:opacity-40'
  const today = Date.now()
  return (
    <dialog ref={dialog} tabIndex={-1} aria-label="Jyotish chart" onClose={onClose} style={{ ...neutralPart(brightness), width: '100vw', height: '100dvh' }}
      className="m-0 p-0 max-w-none max-h-none border-0 outline-none bg-[#03070d] text-slate-100 overflow-y-auto">
      <div className="min-h-full lg:h-full flex flex-col">
        <div className="p-4 sm:p-6 pb-0 sm:pb-0 flex items-start justify-between gap-4 lg:absolute lg:inset-x-0 lg:z-10 lg:pointer-events-none">
          <div>
            <h2 className="text-[17px] sm:text-xl tracking-[0.18em] uppercase">Jyotish</h2>
            <p className="mt-1 text-[12px] text-slate-200 lg:max-w-[17rem]">
              {birth.name && <span className="block">{birth.name}</span>}{dateName(birthLocal)}{birth.hasTime ? ` · ${clockOf(birthLocal)}` : <> · hour not known</>}
            </p>
          </div>
          <button type="button" onClick={() => dialog.current.close()} aria-label="Close" className="window-close pointer-events-auto -m-2 p-3 text-slate-200 hover:text-white">
            <svg viewBox="0 0 12 12" aria-hidden="true" className="w-4 h-4"><path d="M1 1l10 10M11 1L1 11" stroke="currentColor" strokeWidth="1.2"/></svg>
          </button>
        </div>

        <div className="flex-1 min-h-0 flex flex-col lg:grid lg:grid-cols-[14rem_minmax(0,1fr)_14rem] xl:grid-cols-[17rem_minmax(0,1fr)_19rem] lg:gap-6 px-3 sm:px-6 pt-2 lg:pt-3">
          <ul className="order-2 lg:order-1 lg:self-center lg:mt-16 w-full max-w-xl mx-auto grid grid-cols-2 lg:grid-cols-1 gap-x-3">
            {rows?.map(({ part, name, value: text, hint }) => (
              <li key={part}>
                <button type="button" aria-pressed={chosen === `part:${part}`} onClick={() => choose(`part:${part}`)}
                  className="w-full px-2 py-0.5 lg:py-1 rounded text-start hover:bg-white/5 aria-pressed:bg-white/10">
                  <span className="block text-[10px] text-slate-400">{name}</span>
                  <span className="block text-[13px] lg:text-[14px] text-slate-100">{text}</span>
                  <span className="hidden lg:block text-[11px] text-slate-400">{hint}</span>
                </button>
              </li>
            ))}
          </ul>
          <div className="order-1 lg:order-2 relative w-full max-w-[34rem] lg:max-w-none mx-auto aspect-square lg:aspect-auto lg:h-full min-h-0">
            <div className="absolute inset-0">
              {chart && <JyotishChart style={style} first={first} inside={inside} outside={outside} degrees={!isNinths} elongation={birth.hasTime ? elongationOf(grahas) : undefined} dayElongation={elongationOf(days.bodies)}
                chosen={chosen} lit={lit} litName={pointed?.name} brightness={brightness} onChoose={choose} label={t`Jyotish chart for ${dateName(birthLocal)}`}/>}
            </div>
            {!chart && <div role="status" className="absolute inset-0 flex flex-col items-center justify-center gap-3 px-6 text-center text-[12px] text-slate-200">
              {failed ? <>Could not calculate this chart.<button type="button" onClick={ask} className="underline underline-offset-2 hover:text-white">Try again</button></> : 'Calculating…'}
            </div>}
          </div>
          <div className="order-3 lg:self-center w-full max-w-xl mx-auto px-2 py-1 min-h-[11rem] text-[12px] leading-relaxed text-slate-200">
            {told ? <div aria-live={playing ? 'off' : 'polite'}>
              <p className="text-[14px] tracking-[0.08em] text-white">{told.name}</p>
              {told.under && <p className="text-[11px] text-slate-400">{told.under}</p>}
              {told.lines.filter(Boolean).map(line => <p key={line} className="mt-1.5">{line}</p>)}
            </div> : <div className="text-slate-300">
              <p>This is the chart in the manner of India. Each field is a house and a whole sign. Inside are the planets of the birth, and around the square those of the day below.</p>
              <p className="mt-2">The three lines are the periods of the life, each ruled by a planet. Pull along them to go through the years.</p>
              <p className="mt-2">Choose a planet, a house, a period or a line of the list to read about it.</p>
            </div>}
          </div>
        </div>

        <div className="sticky bottom-0 bg-[#03070d]/95 max-sm:bg-[#03070d] px-3 sm:px-6 pt-2 pb-3 sm:pb-4">
          <div className="mx-auto max-w-[1000px]">
            {levels && <DashaBands levels={levels} birth={birth.instant} instant={instant} clock={birth.clock} chosen={chosen} brightness={brightness} onMove={goTo}
              onChoose={level => setChosen(`period:${level}`)}/>}
            <div className="mt-2 flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5">
              <div className="time-row flex items-center gap-2">
                <button type="button" disabled={!levels} onClick={() => setPlaying(!playing)} aria-label={playing ? 'Stop' : 'Let the days go by'} className={button + 'w-9'}>
                  <svg viewBox="0 0 12 12" aria-hidden="true" className="w-3 h-3" fill="currentColor"><path d={playing ? 'M2 1h3v10H2zM7 1h3v10H7z' : 'M2.5 0.5l9 5.5-9 5.5z'}/></svg>
                </button>
                <span className="min-w-24 px-1 text-center text-[12px] tabular-nums whitespace-nowrap">{dateName(local)}</span>
              </div>
              <button type="button" disabled={!isMoved} onClick={() => goTo(birth.instant)} className={link}>Birth</button>
              <button type="button" disabled={!levels || today <= birth.instant || today > last || Math.abs(today - instant) < DAY} onClick={() => goTo(today)} className={link}>Today</button>
              <Choice name="Kind of square" options={STYLES} value={style} onChange={change(next => { setStyle(next); saveStyle(next) })}/>
              <Choice name="Houses are counted from" options={COUNTS(hasAscendant)} value={from} onChange={change(setFrom)}/>
              <Choice name="Which chart" options={CHARTS(birth.hasTime)} value={division} onChange={change(setDivision)}/>
              <button type="button" disabled={!isMoved} onClick={() => { onPick(instant); dialog.current.close() }} title="The planets of this day around the birth chart" className={link}>See this day on the wheel</button>
            </div>
          </div>
        </div>
      </div>
    </dialog>
  )
}

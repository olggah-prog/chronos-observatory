import { useEffect, useState } from 'react'
import { language, t } from '../i18n'
import { MAYA_YEARS, PENTADS, PTOLEMY_PLANETS, PTOLEMY_SIGNS, RAIN_OF_YEAR, WEATHER_WORDS } from '../data/oldWeather'
import { dateName } from '../utils/calendar'
import { DAY_SIGNS, dateOfJulianDay } from '../utils/maya'
import { localTime } from '../utils/time'
import { kindOfDay, span, temperatures } from '../utils/weather'
import PictureWindow from './PictureWindow'
import WeatherIcon from './WeatherIcon'

const TITLE = 'Weather by the old books'
const LINK = 'underline underline-offset-2 hover:text-slate-100'
const SIGNS = ['Aries', 'Taurus', 'Gemini', 'Cancer', 'Leo', 'Virgo', 'Libra', 'Scorpio', 'Sagittarius', 'Capricorn', 'Aquarius', 'Pisces']
const NAKSHATRAS = ['Ashvini', 'Bharani', 'Krittika', 'Rohini', 'Mrigashira', 'Ardra', 'Punarvasu', 'Pushya', 'Ashlesha', 'Magha', 'Purva Phalguni', 'Uttara Phalguni', 'Hasta', 'Chitra', 'Svati', 'Vishakha', 'Anuradha', 'Jyeshtha', 'Mula', 'Purva Ashadha', 'Uttara Ashadha', 'Shravana', 'Dhanishtha', 'Shatabhisha', 'Purva Bhadrapada', 'Uttara Bhadrapada', 'Revati']

// Marks between the words that are put together here: comma, semicolon, full stop.
const [COMMA, SEMICOLON, STOP] = { zh: ['、', '；', '。'], ja: ['、', '；', '。'], ar: ['، ', '؛ ', '.'], hi: [', ', '; ', '।'], fr: [', ', ' ; ', '.'] }[language] || [', ', '; ', '.']

const wordsOf = kinds => [...new Set(kinds)].map(kind => t(WEATHER_WORDS[kind])).join(COMMA)
const upper = text => text.charAt(0).toUpperCase() + text.slice(1)
const names = planets => planets.map(name => t(name)).join(COMMA)

function System({ name, from, verdict, sources, children }) {
  return (
    <section className="py-4 border-t border-white/[0.08]">
      <h3 className="flex flex-wrap items-baseline gap-x-2 text-[12px] text-slate-100"><span>{name}</span><span className="text-[10px] text-slate-500">{from}</span></h3>
      <p className="mt-1 text-[14px] leading-snug text-white">{verdict}</p>
      <div className="mt-1.5 space-y-1 text-[11px] leading-relaxed text-slate-400">{children}</div>
      <p className="mt-1.5 flex flex-wrap gap-x-3 text-[10px] text-slate-500">{sources.map(([title, href]) => <a key={title} href={href} target="_blank" rel="noreferrer" className={LINK} dir="ltr">{title}</a>)}</p>
    </section>
  )
}

function Ptolemy({ found, on }) {
  const { quarter, month, phase, moon } = found
  const sign = PTOLEMY_SIGNS[month.sign]
  const place = SIGNS[month.sign]
  const planet = PTOLEMY_PLANETS[month.ruler]
  return (
    <System name="Ptolemy" from="Alexandria, 2nd century" verdict={upper(wordsOf([...sign.whole, ...(month.north ? sign.north : sign.south)]))}
      sources={[['Tetrabiblos II.8, II.11, II.12', 'https://penelope.uchicago.edu/Thayer/E/Roman/Texts/Ptolemy/Tetrabiblos/2C*.html']]}>
      <p>{month.kind === 'new' ? t`The month is judged by the new moon of ${on(month.utc)}, in ${place}.` : t`The month is judged by the full moon of ${on(month.utc)}, in ${place}.`}{' '}
        {t`The whole sign brings ${wordsOf(sign.whole)}; the third of it where the Moon stood, ${wordsOf(sign.parts[month.part])}; its side ${month.north ? t('north of the ecliptic') : t('south of the ecliptic')}, ${wordsOf(month.north ? sign.north : sign.south)}.`}</p>
      <p>{t`At this place it was ruled by ${month.ruler}: ${wordsOf(planet)}.`}{quarter.utc !== month.utc && <>{' '}{t`The whole season is ruled by ${quarter.ruler}: ${wordsOf(PTOLEMY_PLANETS[quarter.ruler])}.`}</>}</p>
      <p>{Math.abs(phase.days) <= 3 ? t`The weather turns about now, within three days of the Moon's phase on ${on(phase.utc)}.` : t`The weather turns within three days of the Moon's phases; the nearest one is on ${on(phase.utc)}.`}{' '}
        {t`The Moon goes next to ${moon.planet}: ${wordsOf(PTOLEMY_PLANETS[moon.planet])}.`}</p>
    </System>
  )
}

const indianSign = ({ kind, planets }) => ({
  conjunction: () => t`${names(planets)} stand together, which brings rain.`,
  fire: () => t('Mars and Saturn stand together: storms and fire are feared.'),
  new: () => t('It is about new moon, when rain is likely.'),
  full: () => t('It is about full moon, when rain is likely.'),
  solstice: () => t('The Sun turns back at the solstice, when rain is likely.'),
  ardra: () => t('The Sun is in Ardra, the nakshatra of the storm god, when rain is likely.'),
  one_side: () => t('All five planets stand close to the Sun and on one side of it: rain enough to drown the earth.'),
})[kind]()

function India({ found, on }) {
  const { seeds, signs, ruler } = found
  const other = on(found.other_utc)
  const verdict = seeds.carries ? t`Clouds of this day carry the rain of ${other}` : found.other_carries ? t`Rain of this day was carried by the clouds of ${other}` : t('Between the seasons: clouds carry no rain')
  const kind = seeds.carries ? seeds.kind : found.other_carries ? found.other_kind : null
  const days = seeds.carries ? seeds.days : found.other_days
  return (
    <System name="India" from="6th century and earlier" verdict={verdict}
      sources={[['Varahamihira, Brihat Samhita 21', 'https://www.wisdomlib.org/hinduism/book/brihat-samhita/d/doc228922.html'], ['Brihat Samhita 28', 'https://www.wisdomlib.org/hinduism/book/brihat-samhita/d/doc228988.html'], ['Krishi-Parashara', 'https://cahc.jainuniversity.ac.in/assets/cached_papers/rni/Rainfall_cycles_in_Ancient_Sanskrit_Text.pdf']]}>
      <p>{t`Clouds that form in winter and spring are pregnant with the rain of the monsoon. They give birth after 195 lunar days, when the Moon is back in the same nakshatra. Now it is in ${NAKSHATRAS[seeds.nakshatra]}.`}{' '}
        {kind === 'abundant' && t('The nakshatra of these clouds promises plenty of rain.')}{kind === 'days' && t`The nakshatra of these clouds promises rain for ${days} days on end.`}</p>
      {signs.map(sign => <p key={sign.kind + (sign.planets || '')}>{indianSign(sign)}</p>)}
      <p>{t`The year is ruled by ${ruler}: ${RAIN_OF_YEAR[ruler]}.`}{' '}<span>The rules are made for the Indian monsoon.</span></p>
    </System>
  )
}

const BABYLONIAN_SEASONS = { winter: 'Winter', heat: 'Summer and heat', wind_spring: 'Breezes and warmth', wind_autumn: 'Breezes and warmth' }
const BABYLONIAN_PATHS = { winter: 'The Sun goes on the path of Ea, in the south of the sky.', heat: 'The Sun goes on the path of Enlil, in the north of the sky.', wind_spring: 'The Sun goes on the path of Anu, in the middle of the sky.', wind_autumn: 'The Sun goes on the path of Anu, in the middle of the sky.' }
const babylonianSign = ({ kind, planets, opposite, utc }, on) => ({
  cold: () => t`Cold: ${names(planets)} in Capricorn, Scorpio or the western half of Pisces.`,
  heavy_rain: () => opposite ? t('Heavy rain and high water: Jupiter and Mercury are in opposite signs.') : t('Heavy rain and high water: Jupiter and Mercury are in the same sign.'),
  rain: () => opposite ? t('Rain and high water: Jupiter and Saturn are in opposite signs.') : t('Rain for two or three days: Jupiter and Saturn are in the same sign.'),
  mercury: () => t`Rain and high water: Mercury appeared in winter, on ${on(utc)}.`,
})[kind]()
const BABYLONIAN_SHORT = { cold: 'cold', heavy_rain: 'heavy rain', rain: 'rain', mercury: 'rain' }

function Babylon({ found, on }) {
  const extra = [...new Set(found.signs.map(({ kind }) => t(BABYLONIAN_SHORT[kind])))]
  return (
    <System name="Babylon" from="1st millennium BC" verdict={[t(BABYLONIAN_SEASONS[found.season]), ...extra].join(COMMA)}
      sources={[['MUL.APIN II', 'https://oracc.museum.upenn.edu/cams/gkab/Q002716/html'], ['AO 6449: Ossendrijver, Weather Prediction in Babylonia', 'https://www.researchgate.net/publication/347573155_Weather_Prediction_in_Babylonia']]}>
      <p>{BABYLONIAN_PATHS[found.season]}</p>
      {found.signs.map(sign => <p key={sign.kind}>{babylonianSign(sign, on)}</p>)}
      <p>The rules are made for the land between the Tigris and the Euphrates.</p>
    </System>
  )
}

const saidBy = said => said.map(([who, kinds]) => who ? t`${who}: ${wordsOf(kinds)}` : wordsOf(kinds)).join(SEMICOLON)

function Greece({ found, on }) {
  const { today, before, after } = found
  return (
    <System name="Greek star calendars" from="5th to 1st century BC" verdict={today ? upper(wordsOf(today.flatMap(([, kinds]) => kinds))) : t('Nothing is noted for this day')}
      sources={[['Geminus, Introduction to the Phenomena', 'https://eulogikon.org/works/geminus-rhodes-calendar-nwa-ac.pdf']]}>
      <p>{t`Astronomers noted the weather for the days of the Sun in each sign. This is day ${found.day} in ${SIGNS[found.sign]}.`}{today && ` ${saidBy(today)}${STOP}`}</p>
      <p>{t`Before, ${on(before.utc)}. ${saidBy(before.said)}.`}</p>
      <p>{t`Next, ${on(after.utc)}. ${saidBy(after.said)}.`}</p>
      <p>They watched it in Greece and on the coast of Asia Minor.</p>
    </System>
  )
}

function China({ found, on }) {
  const { chinese, name } = PENTADS[found.now]
  return (
    <System name="China" from="last centuries BC" verdict={t(name)} sources={[['Yi Zhou Shu 52', 'https://ctext.org/lost-book-of-zhou/shi-xun'], ['Li Ji, Yue Ling', 'https://ctext.org/liji/yue-ling']]}>
      <p><span lang="zh">{chinese}</span>. {found.is_now ? 'This is one of the 72 parts of the year, five days each.' : t`The year has 72 parts of five days. This is the last one that spoke of the weather; it began on ${on(found.since_utc)}.`}</p>
      <p>{t`Next, ${on(found.next_utc)}. ${PENTADS[found.next].name}.`}</p>
      <p>The rules are made for the north of China, on the Yellow River.</p>
    </System>
  )
}

function Maya({ found }) {
  const name = DAY_SIGNS[found.bearer].name
  const year = MAYA_YEARS[name]
  return (
    <System name="Maya" from="Yucatán, 13th to 16th century" verdict={t(year.short)}
      sources={[['Diego de Landa, Relación de las cosas de Yucatán', 'https://sacred-texts.com/nam/maya/ybac/ybac39.htm'], ['Dresden Codex 25–28, 31b–35b: Vail & Looper', 'https://www.elsevier.es/en-revista-estudios-cultura-maya-96-articulo-world-renewal-rituals-among-postclassic-S0185257415300046']]}>
      <p>{t`A year was judged by the day that begins it. This one, from ${dateName(dateOfJulianDay(found.first_day))} to ${dateName(dateOfJulianDay(found.last_day))}, begins with ${name}: ${year.landa}.`}</p>
      <p>{t`The Dresden Codex begins the same year with ${DAY_SIGNS[found.codex_bearer].name} and says: ${year.codex}.`}</p>
      <p>We have found no Maya rule for the weather of a single day.</p>
    </System>
  )
}

/** The real weather in one line, to compare with. */
function InFact({ answer }) {
  const { icon, words } = kindOfDay(answer)
  const warmth = temperatures(answer)
  if (!words && !warmth) return null
  return (
    <div className="pb-4 flex items-center gap-3 text-[13px] text-slate-200">
      <WeatherIcon icon={icon} className="w-7 h-7"/>
      <p><span className="text-slate-500">{answer.calculated?.source === 'ECMWF' ? 'Forecast' : 'In fact'}</span>{'  '}{warmth && <span dir="ltr" className="tabular-nums">{span(warmth.low, warmth.high)}</span>}{warmth && words && ' · '}{words}</p>
    </div>
  )
}

/**
 * What the old systems of the sky would say about the weather of a day. `load({ dt, lat, lon, day })` asks the server; `at` is the moment of the chart, `clock` that of the `place`,
 * and `real` the answer about the real weather, if there is one.
 */
export default function OldWeather({ load, at, clock, place, real, brightness, onClose }) {
  const [found, setFound] = useState(null)
  const [failed, setFailed] = useState(false)
  const [again, setAgain] = useState(0)
  const local = localTime(at, clock)

  useEffect(() => {
    let left = false
    setFailed(false)
    load({ at, local, lat: place.latitude, lon: place.longitude }).then(answer => { if (!left) setFound(answer) }, () => { if (!left) setFailed(true) })
    return () => { left = true }
  }, [at, place.latitude, place.longitude, again])

  const on = utc => dateName(localTime(utc * 1000, clock))
  return (
    <PictureWindow title={TITLE} note={`${dateName(local)} · ${place.name}`} label={TITLE} room={200} brightness={brightness} onClose={onClose}>
      {() => (
        <div className="overflow-y-auto overscroll-contain pe-1" style={{ maxHeight: 'calc(100svh - 120px)' }}>
          {!found ? failed
            ? <div className="text-[11px] text-slate-300"><p>The server does not answer now.</p><button type="button" onClick={() => setAgain(count => count + 1)} className={'py-1 ' + LINK}>Try again</button></div>
            : <p role="status" className="text-[11px] text-slate-400">Reading the old books…</p>
          : <>
            {real && <InFact answer={real}/>}
            <Ptolemy found={found.ptolemy} on={on}/>
            <India found={found.india} on={on}/>
            <Babylon found={found.babylon} on={on}/>
            <Greece found={found.greece} on={on}/>
            <China found={found.china} on={on}/>
            <Maya found={found.maya}/>
          </>}
        </div>
      )}
    </PictureWindow>
  )
}

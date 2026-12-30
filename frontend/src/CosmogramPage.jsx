import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { MORE_STAR_NAMES, STAR_FACTS } from './data/facts'
import { flushSync } from 'react-dom'
import AboutChart from './components/AboutChart'
import AstroGlyph from './components/AstroGlyph'
import BesideColumn from './components/BesideColumn'
import BrightnessSlider from './components/BrightnessSlider'
import ChartLine from './components/ChartLine'
import ChartTextLinks from './components/ChartTextLinks'
import CitySearch, { cityLabel } from './components/CitySearch'
import CoordinateInput, { parseCoordinate } from './components/CoordinateInput'
import CosmogramWheel from './components/CosmogramWheel'
import DateTimeFields from './components/DateTimeFields'
import EclipseOnEarth from './components/EclipseOnEarth'
import EventBar from './components/EventBar'
import EventsBeside from './components/EventsBeside'
import LanguageChoice from './components/LanguageChoice'
import PageLinks, { PAGES } from './components/PageLinks'
import PeopleBeside from './components/PeopleBeside'
import { JapaneseYearsBeside, JapaneseYearsWindow } from './components/JapaneseYears'
import PeriodsBeside from './components/PeriodsBeside'
import PeriodsWindow from './components/PeriodsWindow'
import BesideWindow from './components/BesideWindow'
import Pane from './components/Pane'
import PhoneMenu from './components/PhoneMenu'
import PhoneTabs from './components/PhoneTabs'
import PersonSearch from './components/PersonSearch'
import ReturnChoice from './components/ReturnChoice'
import SaveChart from './components/SaveChart'
import SeasonOnEarth from './components/SeasonOnEarth'
import SelectedCard from './components/SelectedCard'
import Sheet from './components/Sheet'
import Timeline from './components/Timeline'
import TransitBar, { MODES, adviceFor } from './components/TransitBar'
import WeatherMark from './components/WeatherMark'
import WeatherOfDay from './components/WeatherOfDay'
import { ASPECT_TYPES, MAJOR_ASPECTS, aspectColor, isClose } from './utils/aspects'
import { chartText, fileName } from './utils/chartText'
import { keepChart, takeChart } from './utils/keptChart'
import { brightRetrograde, loadBrightness, neutral, neutralPart, saveBrightness } from './utils/brightness'
import { cometName, shownComets } from './utils/comets'
import { MOVING, canBePulled, chartOnWheel, movingAngle } from './utils/directions'
import { NO_MANSIONS, shownMansions } from './utils/mansions'
import { eclipseName } from './utils/eclipse'
import { aspectKey, bodyKey, starKey } from './utils/highlight'
import { EVENTS, eventAddress, eventPlace } from './utils/history'
import { chartAddress, isOwn as isOwnChart, loadCharts, saveChart } from './utils/people'
import { POINT_ORB, pointConjunctions, shownPoints } from './utils/points'
import { returnNote } from './utils/returns'
import { findSelected } from './utils/selection'
import { seasonPoints } from './utils/seasons'
import { clockError, clockOf, dateName, dateOf, isJulian, isoOf, localOf } from './utils/calendar'
import { clockAt, inRange, instantOf, localTime, midnightBefore, moveTime } from './utils/time'
import { useAddress } from './hooks/useAddress'
import { useHall } from './hooks/useHall'
import { usePanes } from './hooks/usePanes'
import { usePhone } from './hooks/usePhone'
import { useSynchronies } from './hooks/useSynchronies'
import { useWeather } from './hooks/useWeather'
import { useSkyBeside } from './utils/skyBeside'
import { HOUSE_SYSTEM_LABELS, failsNearPoles } from './utils/houses'
import { USUAL_ORBS, chartAspects, onlyClosest } from './utils/orbs'
import { houseOf, natalName, plainName, spokenName, transitAspects } from './utils/transits'
import { julianDayOf } from './utils/maya'
import { weatherDay } from './utils/weather'
import { language, t } from './i18n'

// The stars and the drawing of the sky are loaded only when they are needed.
const RealSkyBeside = lazy(() => import('./components/RealSkyBeside'))
const SkyPorthole = lazy(() => import('./components/SkyPorthole'))
const AncientSkiesHall = lazy(() => import('./components/AncientSkiesHall'))
const HallBeside = lazy(() => import('./components/HallBeside'))
const JyotishBeside = lazy(() => import('./components/JyotishBeside'))
const PoleStarsBeside = lazy(() => import('./components/PoleStarsBeside'))
const PoleStarsWindow = lazy(() => import('./components/PoleStarsWindow'))
const CyclesBeside = lazy(() => import('./components/CyclesBeside')) // with the tables of 7000 years
const CyclesWindow = lazy(() => import('./components/CyclesWindow'))
const SynchroniesBeside = lazy(() => import('./components/SynchroniesBeside'))
const SynchroniesWindow = lazy(() => import('./components/SynchroniesWindow'))
const JyotishWindow = lazy(() => import('./components/JyotishWindow'))
const RealSkyWindow = lazy(() => import('./components/RealSkyWindow'))

// What can stand on a phone's screen, in the order of its menu, and what each needs. Those without a name here are named in PageLinks.
const always = () => true
const VIEWS_OF_PHONE = {
  wheel: { name: 'Wheel', when: always },
  sky: { name: 'Real Sky', about: 'The sky as it is above this place', when: ({ sky }) => sky },
  details: { name: 'Planets and aspects', about: 'About what is chosen on the wheel, and the list of aspects', when: always },
  jyotish: { when: ({ single }) => single },
  synchronies: { name: 'Synchronies', about: 'What fell together at this moment, in the sky and on the Earth', when: ({ single }) => single },
  periods: { name: 'Life periods', about: 'The transits of a life on a strip of years', when: ({ birth }) => birth },
  japan: { name: 'Japanese years', about: 'The heavy years of a life in Japan: dangerous ages and three years of every twelve', when: ({ single }) => single },
  weather: { name: 'Weather', when: ({ weather }) => weather },
  season: { name: 'Season', about: 'How the Sun lights the Earth on this day', when: ({ single }) => single },
  cycles: { when: ({ single }) => single },
  hall: { when: ({ single }) => single },
  poles: { when: ({ single }) => single },
  people: { when: ({ single }) => single },
  events: { when: ({ single }) => single },
}

const API_BASE = import.meta.env.VITE_API_URL || ''

const INPUT_CLASS = 'w-full bg-[#091321] border border-white/15 rounded px-2 py-2 text-xs text-slate-200'
const ACTION_CLASS = 'py-1.5 underline underline-offset-2 hover:text-slate-100'
const LABEL_CLASS = 'block text-[8px] tracking-[0.2em] text-slate-500 uppercase mb-1'

// While time moves, the next chart is asked for only after the previous one has come,
// and not sooner than this many milliseconds after it was asked for.
const TRAVEL_PAUSE = 150
const TRAVEL_TIMEOUT = 15000
const RECENT_CHARTS = 6
const NOT_FOUND = 'Could not find the date'
const LET_GO_TIME = 250 // ms: the wheel comes to rest after a planet is let go
const TURN_BACK_TIME = 700 // ms: the same when it has to turn to the new Ascendant

const EVENT_ADDRESS = { eclipse: 'eclipse', season: 'season', comet: 'comets/perihelion' }

// The page can be opened at a moment, with a comet on the wheel: ?t=1986-02-09T11:00:00Z&comet=1P,
// with the chart of a person, and the transits of today around it: ?person=Q937&transits=1,
// with a synastry of two people: ?person=Q37463&with=Q7186,
// with progressions or solar arcs instead: ?person=Q937&transits=progressions,
// or with the chart of an event of history: ?event=gagarin
function askedInAddress() {
  const params = new URLSearchParams(window.location.search)
  const instant = Date.parse(params.get('t'))
  return { instant: Number.isFinite(instant) && inRange(instant) ? instant : null, comet: params.get('comet'), person: params.get('person'), event: params.get('event'), transits: params.has('transits'), moving: params.get('transits') in MOVING ? params.get('transits') : 'transits', second: params.get('with') }
}

const chartBefore = takeChart() // from before the language was changed

const wait = ms => new Promise(resolve => setTimeout(resolve, ms))

function localIso(value, offset) {
  if (!value || !offset) return ''
  return value + ':00' + offset
}

// Transits are shown by the person's own clock, wherever the birth was.
const ownClock = () => ({ timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone })

// Who the person is and the moment of birth, from the server or from the saved charts.
async function findPerson(id) {
  if (isOwnChart(id)) {
    const chart = loadCharts().find(item => item.id === id)
    if (!chart) throw new Error('This chart is not saved in this browser.')
    const { name, datetime, offset, lat, lon, place, city, timeUnknown } = chart
    return { person: { id, name }, city, moment: { datetime, offset, lat, lon, place, timeUnknown, clock: clockFor({ datetime, offset }, city?.timezone) } }
  }
  const response = await fetch(API_BASE + '/api/person?' + new URLSearchParams({ id, lang: language }))
  const person = await response.json().catch(() => null)
  if (!response.ok) throw new Error(typeof person?.detail === 'string' ? person.detail : 'The person could not be found. Try again.')
  if (!person.local) throw new Error(t`There is no chart for ${person.name}: the day of birth is not known.${person.proposed.length ? ' Choose one of the proposed dates on the People page.' : ''}`)
  const { place, local, offset, time } = person
  // Without a place there is no horizon, and the time is always unknown then; any point of the Earth gives the same planets.
  return {
    person,
    city: place && { ...place, region: '' },
    moment: {
      datetime: local, offset, lat: place?.latitude ?? 0, lon: place?.longitude ?? 0, place: place ? cityLabel({ ...place, region: '' }) : 'Place not known', placeUnknown: !place,
      timeUnknown: !time, clock: clockFor({ datetime: local, offset }, place?.timezone),
    },
  }
}

// The same for an event of history, which takes the place of the person. Its name is in `event`.
function findEvent(id) {
  const event = EVENTS.find(item => item.id === id)
  if (!event) throw new Error('This event is not in the list.')
  const { local, offset, time, place } = event
  return {
    event,
    person: { id: event.id, name: event.title },
    city: place.timezone ? { ...place, region: '' } : null,
    moment: {
      datetime: local, offset, lat: place.latitude, lon: place.longitude, place: eventPlace(event),
      timeUnknown: time === 'unknown', clock: clockFor({ datetime: local, offset }, place.timezone),
    },
  }
}

// The clock of the place, unless the source counts the time of birth by another one: then its offset is kept.
function clockFor({ datetime, offset }, timeZone) {
  const clock = timeZone ? { timeZone } : { offset }
  return clockAt(instantOf(localOf(datetime), { offset }), clock).offset === offset ? clock : { offset }
}

// The second person of a synastry, as the form has it. `record` is { person, city, moment }, as from findPerson(), until
// something in the row is changed; its `person` is null when it is a chart entered by hand that has changed places.
const NO_SECOND = { record: null, datetime: '', city: null, offset: '', timeUnknown: false }

const secondFrom = record => ({
  record, datetime: record.moment.datetime, city: record.city, offset: record.moment.offset, timeUnknown: record.moment.timeUnknown,
})

const nameOf = (record, otherwise) => record?.person?.name || otherwise

const NO_POINTS = []
const ANGLE_NAMES = ['ASC', 'DSC', 'MC', 'IC']

function chartParams(moment, zodiac, houseSystem) {
  return new URLSearchParams({
    dt: localIso(moment.datetime, moment.offset), lat: moment.lat, lon: moment.lon, house_system: houseSystem, zodiac,
  })
}

// What a clock in the time zone (the computer's own by default) shows right now.
function nowIn(timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone) {
  return clockAt(Date.now(), { timeZone })
}

async function fetchCurrentCity(params) {
  const response = await fetch(API_BASE + '/api/current-city?' + new URLSearchParams({ ...params, lang: language }))
  if (!response.ok) throw new Error('City lookup failed')
  return (await response.json()).city
}

// Rounded to about a kilometre: enough for the chart, and no more is sent than needed.
function locate() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error('Geolocation is not supported'))
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => resolve({ lat: coords.latitude.toFixed(2), lon: coords.longitude.toFixed(2) }),
      reject,
      { timeout: 10000, maximumAge: 600000 },
    )
  })
}

const TYPE_CITY_HINT = 'You can type your city above instead, then choose “Set to now” and “Remember this city”.'

function locationErrorText(err) {
  if (err.code === 1) return t('Your browser did not share your location. If it did not ask you, location may be turned off in the browser or computer settings.') + ' ' + t(TYPE_CITY_HINT)
  if (err.code === 2 || err.code === 3) return t('Your computer could not find its location.') + ' ' + t(TYPE_CITY_HINT)
  return t('Could not look up your city.') + ' ' + t(TYPE_CITY_HINT)
}

// The person's own city, kept only in this browser. Storage can be turned off.
// The "chronos." prefix stays from the old name, so saved settings are not lost.
const MY_CITY_KEY = 'chronos.myCity'

function loadMyCity() {
  try {
    const city = JSON.parse(localStorage.getItem(MY_CITY_KEY))
    const complete = city && city.name && city.timezone && Number.isFinite(city.latitude) && Number.isFinite(city.longitude)
    if (!complete) return null
    nowIn(city.timezone) // throws when this browser does not know the time zone
    return city
  } catch {
    return null
  }
}

function saveMyCity(city) {
  try {
    localStorage.setItem(MY_CITY_KEY, JSON.stringify({ ...city, language }))
    return true
  } catch {
    return false
  }
}

// A city that was kept has the names of the language of that time. The search knows it by any of its names.
async function inThisLanguage(city) {
  if (!city || (city.language || 'en') === language) return city
  const params = new URLSearchParams({ q: city.name, lang: language })
  const found = await fetch(API_BASE + '/api/cities?' + params).then(response => response.json()).then(({ cities }) => cities.find(item => isSameCity(item, city))).catch(() => null)
  return found ? { ...found, language } : city
}

function isSameCity(a, b) {
  return Boolean(a && b) && a.latitude === b.latitude && a.longitude === b.longitude
}

async function locationAlreadyAllowed() {
  try {
    return (await navigator.permissions.query({ name: 'geolocation' })).state === 'granted'
  } catch {
    return false
  }
}

// The UTC offsets a clock in the city could have had at that local time:
// one normally, two in the hour repeated in autumn, none in the hour skipped in spring.
function useCityOffsets(city, datetime) {
  const [state, setState] = useState({ status: 'idle', offsets: [] })
  const timezone = city?.timezone
  useEffect(() => {
    if (!timezone || !datetime) {
      setState({ status: 'idle', offsets: [] })
      return
    }
    const controller = new AbortController()
    setState({ status: 'loading', offsets: [] })
    const timer = setTimeout(async () => {
      try {
        const params = new URLSearchParams({ dt: datetime, tz: timezone })
        const response = await fetch(API_BASE + '/api/local-offset?' + params, { signal: controller.signal })
        if (!response.ok) throw new Error('Offset lookup failed')
        const { offsets } = await response.json()
        setState({ status: 'done', offsets })
      } catch {
        if (!controller.signal.aborted) setState({ status: 'failed', offsets: [] })
      }
    }, 200)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [timezone, datetime])
  return state
}

function CityTimeZone({ city, datetime, lookup, offset, onOffsetChange }) {
  if (!city || !datetime) return <span className="text-slate-500">Found from city and date</span>
  if (lookup.status === 'failed') return <span className="text-red-300">Could not find the time zone. Enter coordinates by hand or try again later.</span>
  if (lookup.status !== 'done') return <span className="text-slate-500">Checking…</span>
  if (!lookup.offsets.length) return <span className="text-amber-200">This time did not exist: clocks were moved forward. Check the time.</span>
  if (lookup.offsets.length === 1) return <span className="text-slate-200">UTC{offset}</span>
  return (
    <select value={offset} onChange={e=>onOffsetChange(e.target.value)} aria-label="UTC offset" className={INPUT_CLASS}>
      {lookup.offsets.map((item, i)=><option key={item} value={item}>UTC{item} ({i ? 'after' : 'before'} clock change)</option>)}
    </select>
  )
}

// What to know about an old date: which calendar it is in, and how sure its clock time is.
function OldDateNote({ local }) {
  if (!isJulian(local)) return null
  const hours = clockError(local)
  const about = hours < 0.75 ? 'half an hour' : hours < 1.25 ? 'an hour' : t`${Math.round(hours * 2) / 2} hours`
  return (
    <p className="text-center mt-3 px-3 text-[11px] leading-relaxed text-slate-400">
      Julian calendar (used before 15 October 1582).
      {hours >= 0.4 && t` Clock time this far back is uncertain by about ${about}: the Ascendant, houses and eclipse times are approximate, and the Moon may be ${(hours * 0.55).toFixed(1)}° off.`}
    </p>
  )
}

// Says which of the two charts a row of the form is for.
function RowLabel({ name, children }) {
  return <span className={LABEL_CLASS}><span className="me-1.5 text-[11px] text-slate-100">{name}</span>{children}</span>
}

export default function CosmogramPage() {
  const [datetime, setDatetime] = useState(() => nowIn().datetime)
  const [timeUnknown, setTimeUnknown] = useState(false)
  const [person, setPerson] = useState(null) // { person, city, moment }, whose chart it is, or an event, see findEvent(), until the form is changed
  const [manual, setManual] = useState(false)
  const [city, setCity] = useState(null)
  const [repeatedHourOffset, setRepeatedHourOffset] = useState('')
  const [utcOffset, setUtcOffset] = useState('')
  const [latitude, setLatitude] = useState('')
  const [longitude, setLongitude] = useState('')
  const [houseSystem, setHouseSystem] = useState('P')
  const [data, setData] = useState(null)
  const [natal, setNatal] = useState(null) // with transits: { moment, zodiac, data } of the birth chart; `data` then has the transits. In a synastry it is the first person, and `data` has the second one, who is in `natal.second`
  const [choosingPair, setChoosingPair] = useState(false) // the form has a row for the second person of a synastry
  const [second, setSecond] = useState(NO_SECOND) // what is in that row
  const [moving, setMoving] = useState('transits') // what moves around the birth chart, see MOVING
  const [typedTransit, setTypedTransit] = useState(null) // a new date of the transits, until it is calculated
  const [orbs, setOrbs] = useState(USUAL_ORBS) // for each kind of chart, the orb of each aspect
  const [caption, setCaption] = useState(null) // { local, offset, place, placeUnknown, timeUnknown } of the chart
  const [motion, setMotion] = useState(null) // how the wheel moves to the chart in `data`; at once when null
  const [pulled, setPulled] = useState(null) // the planet that is being moved by hand
  const [line, setLine] = useState(null) // where the timeline stands: { instant, clock }
  const [origin, setOrigin] = useState(null) // the moment the chart was first calculated for
  const [returnBody, setReturnBody] = useState('Saturn') // whose returns are gone through
  const [latestReturn, setLatestReturn] = useState(null) // the last one that was gone to: { found, instant, birth, zodiac }
  const [chosenView, setView] = useState('local')
  const [shownAspects, setShownAspects] = useState(MAJOR_ASPECTS)
  const [hidden, setHidden] = useState([]) // planets, nodes and angles switched off
  const [hiddenStars, setHiddenStars] = useState(() => Object.keys(STAR_FACTS)) // all of them, until they are switched on
  const [cometChoice, setCometChoice] = useState(() => {
    const { instant, comet } = askedInAddress()
    return { bright: true, chosen: [], off: [], visited: comet && { id: comet, instant: instant ?? Date.now() } }
  })
  const [pointChoice, setPointChoice] = useState({ shown: [], trueLilith: false }) // see shownPoints()
  const [mansionChoice, setMansionChoice] = useState(NO_MANSIONS) // see shownMansions()
  const [brightnessPosition, setBrightnessPosition] = useState(loadBrightness)
  const brightness = brightnessPosition / 100
  const [zodiac, setZodiac] = useState('sidereal')
  const [selectedKey, setSelectedKey] = useState(bodyKey('Sun')) // what the card on the right tells about
  const [highlighted, setHighlighted] = useState([]) // what the person has clicked on the wheel
  const [loading, setLoading] = useState(false)
  const [skyOpen, setSkyOpen] = useState(false) // the window with the large sky
  const [skyShow, setSkyShow] = useState({ figures: true, zodiac: true, houses: false, daylight: true })
  const skyBeside = useSkyBeside()
  const phone = usePhone()
  const canShow = useRef({}) // which of the views of a phone exist for the chart
  const [sheet, setSheet] = useState(null) // what is open at the bottom of a phone: 'wheel' or 'sky'
  const [menuFor, setMenuFor] = useState(null) // the part of the screen that the menu of a phone is open for
  const closeSheet = useCallback(() => setSheet(null), [])
  const panes = usePanes(id => VIEWS_OF_PHONE[id] ? VIEWS_OF_PHONE[id].when(canShow.current) : false)
  const [skyHeight, setSkyHeight] = useState(270) // pixels, of the small sky
  const hall = useHall()
  const jyotish = useAddress('/jyotish')
  const poles = useAddress('/pole-stars')
  const cycles = useAddress('/cycles')
  const [polesInEgypt, setPolesInEgypt] = useState(false) // the large picture opens at the age of the first pyramids
  const [globeOpen, setGlobeOpen] = useState(false) // the large globe with the eclipse
  const [seasonOpen, setSeasonOpen] = useState(false) // the large picture of solstices and equinoxes
  const [synchroniesOpen, setSynchroniesOpen] = useState(false) // the large window with what fell together
  const [weatherOpen, setWeatherOpen] = useState(false) // the large window with the weather
  const [besideId, setBeside] = useState(null) // what the upper rows have opened beside the wheel: 'weather', 'synchronies', 'eclipse', 'season', 'cycles', 'hall', 'poles', 'jyotish', 'people', 'events', 'periods', 'japan', or 'first' or 'second' for whose chart it is
  const [periodsOpen, setPeriodsOpen] = useState(false) // the large window with the life periods
  const [japanOpen, setJapanOpen] = useState(false) // and the one with the heavy years of Japan
  const [aboutOpen, setAboutOpen] = useState(null) // 'first' or 'second', the same large where there is no room beside
  const [peopleText, setPeopleText] = useState('') // what is searched for in the small window with people
  const [eventGroup, setEventGroup] = useState('') // and the kind of events in the other one
  const [skyGoal, setSkyGoal] = useState(null) // what the sky is turned to after a paran or a rising: { instant, items: [{ name, said }], chosen }
  const [searching, setSearching] = useState(false) // for the nearest eclipse, solstice or equinox
  const [error, setError] = useState('')
  const [formOpen, setFormOpen] = useState(false) // the date and the city are one line until they are to be changed

  const [myCity, setMyCity] = useState(loadMyCity)
  const [locating, setLocating] = useState(false)
  const touched = useRef(false) // the person has started to use the form
  const lastRun = useRef(0)
  const lastMoment = useRef(null) // what the latest calculation was asked for
  const shownMoment = useRef(null) // what the chart on the screen was calculated for
  const restingAt = useRef(null) // the instant where time was last set or stopped
  const nextMoment = useRef(null) // where the timeline has gone since the latest calculation began
  const pull = useRef(null) // where the pull began: { name, moment, longitude, still, stopped }
  const travelling = useRef(false)
  const travelRequest = useRef(null)
  const recentCharts = useRef(new Map()) // so that the wheel can come to rest at once
  const wheel = useRef(null) // the moment that the wheel has reached, and how to stop it
  const wantedZodiac = useRef(zodiac)
  const wantedHouses = useRef(houseSystem)
  const wantedMoving = useRef(moving)
  const wantedNatal = useRef(null) // the moment of the birth chart that there should be, or null without transits
  const shownNatal = useRef(null) // the same as `natal`
  const beforeTransits = useRef(null) // what was switched off then
  const leftLocal = useRef(false) // the view was changed for want of the hour of birth
  const form = useRef(null)
  const formLine = useRef(null) // the button that opens the form
  const keepFormFor = useRef(null) // the chart that comes while the form stays open, see `chart` in momentOfForm()
  const birthPerson = useRef(null) // the same as `person`

  const lookup = useCityOffsets(manual ? null : city, datetime)
  const cityOffset = lookup.offsets.includes(repeatedHourOffset) ? repeatedHourOffset : lookup.offsets[0] || ''
  const ready = manual || !city || !datetime || Boolean(cityOffset)
  const secondLookup = useCityOffsets(second.record ? null : second.city, second.datetime)
  const secondOffset = second.record?.moment.offset || (secondLookup.offsets.includes(second.offset) ? second.offset : secondLookup.offsets[0] || '')
  const secondComplete = Boolean(second.record || (second.city && second.datetime && secondOffset))

  const isPair = Boolean(natal?.second)
  const pairForm = choosingPair || isPair
  const hasTransits = Boolean(natal) && !isPair
  const mode = pairForm ? 'synastry' : natal ? 'transits' : 'one'
  const chart = useMemo(() => chartOnWheel(data), [data]) // `data` stays the sky of the day
  const directed = data?.directed
  const directedNote = directed && (directed.kind === 'progressions' ? t`progressed day ${dateName(localTime(Date.parse(directed.progressed_utc), natal.moment.clock))}` : t`arc ${directed.arc.toFixed(2)}°`)
  const chartKind = isPair ? 'synastry' : directed ? 'directed' : natal ? 'transits' : 'one' // what is on the wheel, even while the second person is being chosen
  const chartOrbs = orbs[chartKind]
  const pointOrb = chartOrbs.conjunction === USUAL_ORBS.one.conjunction ? POINT_ORB : chartOrbs.conjunction // in one chart
  const [firstName, secondName] = [nameOf(person, 'First'), nameOf(natal?.second, 'Second')]
  const pair = useMemo(() => isPair ? { inner: firstName, outer: secondName } : null, [isPair, firstName, secondName])

  // The wheel shows a birth of which only the day is known. Once time has been moved, it is the sky of a definite moment.
  const birthInstant = natal ? Date.parse(natal.data.timestamp_utc) : origin // what returns are counted from
  // Until time, the birth or the zodiac is changed, the wheel stands at that return.
  const shownReturn = latestReturn && data && latestReturn.birth === birthInstant && latestReturn.zodiac === data.meta.zodiac
    && Math.abs(Date.parse(data.timestamp_utc) - latestReturn.instant) < 60000 ? latestReturn : null
  const dayOnly = Boolean(natal ? natal.moment.timeUnknown : caption?.timeUnknown && Date.parse(data.timestamp_utc) === origin)
  const view = dayOnly ? 'world' : chosenView
  const outerDayOnly = Boolean(natal?.second?.moment.timeUnknown)
  // Without the hour of birth, the progressed Moon is as uncertain as that of the birth.
  const outerUnsure = outerDayOnly || Boolean(directed && dayOnly)
  const uncertainMoons = useMemo(() => [dayOnly && (natal ? natalName('Moon') : 'Moon'), outerUnsure && 'Moon'].filter(Boolean), [dayOnly, natal, outerUnsure])

  // With transits the houses are those of the birth chart.
  const planets = (chart?.planets || []).filter(p => !hidden.includes(p.name) && (view === 'local' || !movingAngle(p.name)))
    .map(p => natal ? { ...p, house: houseOf(p.longitude, natal.data.houses) } : p)
  const natalPlanets = (natal?.data.planets || []).filter(p => !hidden.includes(natalName(p.name)))
  // Calculated points belong to the birth chart, so with transits they stand there.
  const points = useMemo(() => shownPoints((natal?.data || data)?.points, pointChoice, view === 'local'), [data, natal, pointChoice, view])
  const eclipse = data?.eclipse
  const eclipseNote = eclipse && line && t`${eclipseName(eclipse)} · greatest at ${clockOf(localTime(Date.parse(eclipse.greatest_utc), line.clock))}`
  const seasons = useMemo(() => seasonPoints(data, line?.clock), [data, line?.clock])
  const season = seasons.find(point => point.today)
  const seasonNote = season && t`${season.name} · exact at ${season.time}`
  // Without a place there are no angles, so nothing can be in aspect to them.
  const aspects = useMemo(
    () => onlyClosest((natal
      ? transitAspects(chart.planets.filter(p => view === 'local' || !movingAngle(p.name)), [...natal.data.planets, ...points], natal.data.angles, chartOrbs)
      : data ? [...chartAspects(data.planets, data.angles, chartOrbs), ...pointConjunctions(points, data.planets, data.angles, pointOrb)] : [])
      .filter(a => view === 'local' || !(a.planet2.toLowerCase() in data.angles))
      .filter(a => !hidden.includes(a.planet1) && !hidden.includes(a.planet2))
      .filter(a => !uncertainMoons.includes(a.planet1) && !uncertainMoons.includes(a.planet2))
      .filter(a => !(dayOnly && pointChoice.trueLilith && [a.planet1, a.planet2].some(name => plainName(name) === 'Lilith')))
      .sort((a, b) => a.orb - b.orb), shownAspects),
    [data, chart, natal, chartOrbs, pointOrb, shownAspects, view, hidden, uncertainMoons, points, dayOnly, pointChoice]
  )
  const stars = chart?.stars || []
  const starContacts = useMemo(
    () => {
      const isAngle = ({ body }) => body.toLowerCase() in data.angles
      const contacts = natal
        ? [
          ...chart.star_conjunctions.filter(c => !isAngle(c) && (view === 'local' || !movingAngle(c.body))),
          ...natal.data.star_conjunctions.map(c => isAngle(c) ? c : { ...c, body: natalName(c.body) }),
        ].sort((a, b) => a.orb - b.orb)
        : data?.star_conjunctions || []
      return contacts.filter(c => view === 'local' || !isAngle(c)).filter(c => !hidden.includes(c.body) && !uncertainMoons.includes(c.body)).map(c => ({ ...c, key: c.body, body: spokenName(c.body, pair) }))
    },
    [data, chart, natal, view, hidden, uncertainMoons, pair]
  )
  const listedStarContacts = starContacts.filter(c => !hiddenStars.includes(c.star))

  const comets = useMemo(() => shownComets(chart?.comets || [], cometChoice, Date.parse(data?.timestamp_utc)), [data, chart, cometChoice])
  const cometContacts = (chart?.comet_conjunctions || []).filter(({ kind, body }) => !(kind === 'star' ? hiddenStars : hidden).includes(body) && !uncertainMoons.includes(body))

  // The list always has the major aspects, and the minor ones that are switched on.
  // They go by kind, and the closest of a kind is first, as `aspects` go by orb.
  const listedAspects = aspects.filter(a => MAJOR_ASPECTS.includes(a.type) || shownAspects.includes(a.type))
    .sort((a, b) => ASPECT_TYPES.indexOf(a.type) - ASPECT_TYPES.indexOf(b.type))

  // Stars are where they stand in the chart, counted from the equinox.
  const pointed = useMemo(() => skyGoal && data ? skyGoal.items.map(({ name, said }) => {
    const star = data.stars.find(item => item.name === name)
    const at = star && [star.longitude + (data.meta.zodiac === 'tropical' ? 0 : data.meta.ayanamsha_value), star.latitude]
    return { name, at, chosen: name === skyGoal.chosen, said: Math.abs(Date.parse(data.timestamp_utc) - skyGoal.instant) < 60000 ? said : '' }
  }) : undefined, [skyGoal, data])

  const mansionRings = useMemo(() => shownMansions(chart?.mansions, mansionChoice), [chart, mansionChoice])
  const angles = view === 'local' ? (natal?.data || data)?.angles : null
  const selected = data && (findSelected(selectedKey, { mansionRings, comets, points, planets, natalPlanets, angles, stars, seasons, aspects })
    || (planets.length ? { kind: 'body', body: planets[0], name: planets[0].name } : null))
  // A card tells about the usual stars even when they are off, and about the others only when they are chosen.
  const cardStarContacts = starContacts.filter(({ star }) => !MORE_STAR_NAMES.includes(star) || !hiddenStars.includes(star) || star === selected?.star?.name)
  const selectedBody = ['body', 'point'].includes(selected?.kind) ? selected.name : null
  // Aspects of the selected planet or angle come first.
  const isOwn = a => selected && 'name' in selected && (a.planet1 === selected.name || a.planet2 === selected.name)
  const closeColor = brightRetrograde(brightness) // the same red as the letter R
  const orderedAspects = [...listedAspects.filter(isOwn), ...listedAspects.filter(a => !isOwn(a))]

  const houseSystemShown = (natal?.data || data)?.meta.house_system

  // What the closed form says.
  const birthPlace = person ? person.moment.place : manual ? [latitude, longitude].filter(Boolean).join(', ') : city && cityLabel(city)
  const formText = pairForm
    ? (second.record || secondComplete ? '' : 'Choose the second person')
    : phone && person && datetime ? dateName(localOf(datetime)) // the name leaves no room for more
      : [datetime && dateName(localOf(datetime)), datetime && !timeUnknown && clockOf(localOf(datetime)), (phone && !manual ? birthPlace?.split(',')[0] : birthPlace) || t('Choose a city')].filter(Boolean).join(' · ')

  // Over the wheel the form closes like a menu.
  const formFloats = Boolean(data) && formOpen
  useEffect(() => {
    if (!formFloats) return
    const onPointerDown = event => {
      if (!form.current.contains(event.target) && !formLine.current.contains(event.target)) setFormOpen(false)
    }
    const onKeyDown = event => {
      if (event.key !== 'Escape' || event.defaultPrevented) return
      setFormOpen(false)
      formLine.current.focus()
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [formFloats])

  function changeBrightness(next) {
    setBrightnessPosition(next)
    saveBrightness(next)
  }

  // `chart` stays the same when the timeline moves the moment.
  function momentOfForm() {
    if (birthPerson.current) return { ...birthPerson.current.moment, chart: {} }
    if (manual) {
      const [lat, lon] = [latitude, longitude].map(parseCoordinate)
      return { chart: {}, datetime, offset: utcOffset, lat, lon, place: `${lat}, ${lon}`, timeUnknown, clock: { offset: utcOffset } }
    }
    return { chart: {}, datetime, offset: cityOffset, lat: city.latitude, lon: city.longitude, place: cityLabel(city), timeUnknown, clock: { timeZone: city.timezone } }
  }

  function putPerson(next) {
    birthPerson.current = next
    setPerson(next)
  }

  // For the fields of the birth: what they say after a change is no longer about the person.
  const edited = change => value => {
    putPerson(null)
    change(value)
  }

  function calculate(event) {
    event.preventDefault()
    if (pairForm) showPair(momentOfForm(), secondRecord())
    else if (natal) showTransits(typedTransit ? instantOf(localOf(typedTransit), ownClock()) : shownMoment.current.instant)
    else showMoment(momentOfForm())
  }

  // The form is the birth chart, and the planets of the given instant stand around it.
  function showTransits(instant, knownBirth) {
    if (!knownBirth && !firstIsComplete()) return false
    touched.current = true
    const birth = knownBirth || momentOfForm()
    wantedNatal.current = birth
    const clock = ownClock()
    showMoment({ ...birth, ...clockAt(instant, clock), clock, timeUnknown: false })
    return true
  }

  // The row of the second person is not asked about: it can still be empty.
  function firstIsComplete() {
    return Boolean(birthPerson.current) || [...form.current.elements].filter(field => !field.closest('[data-second]')).every(field => field.reportValidity())
  }

  const secondRecord = () => second.record || {
    person: null,
    city: second.city,
    moment: {
      datetime: second.datetime, offset: secondOffset, lat: second.city.latitude, lon: second.city.longitude, place: cityLabel(second.city),
      timeUnknown: second.timeUnknown, clock: { timeZone: second.city.timezone },
    },
  }

  // The search for the first person can end after the second one has been chosen.
  const latestSecond = useRef(null)
  latestSecond.current = secondComplete ? secondRecord() : null
  const choosingSecond = useRef(false) // the form stays open for that
  choosingSecond.current = choosingPair && !secondComplete

  // The first person is the birth chart, with its houses, and the planets of the second one stand around it.
  function showPair(first, record) {
    touched.current = true
    chooseMoving('transits')
    wantedNatal.current = first
    showMoment({ ...record.moment, chart: {}, second: record })
  }

  function showBirthAlone() {
    chooseMoving('transits')
    const birth = natal.moment
    wantedNatal.current = null
    showMoment({ ...birth, chart: {} })
  }

  // The return that stands around the birth chart, as a chart with houses of its own. It still belongs to that birth.
  function showReturnAlone() {
    const birth = natal.moment
    wantedNatal.current = null
    showMoment({ ...birth, ...clockAt(shownReturn.instant, birth.clock), chart: {}, origin: birthInstant })
    setSelectedKey(bodyKey(shownReturn.found.body))
  }

  // `kind` is what is to move around the birth chart, one of MOVING.
  function changeMode(next, kind = 'transits', keepForm = false) {
    if (next === mode) return
    if (next === 'transits') {
      // Both dates are there to be changed at once. After a return they are known.
      if (!shownReturn && !keepForm) setFormOpen(true)
      const birth = firstIsComplete() && momentOfForm()
      if (!birth) return
      chooseMoving(kind)
      keepFormFor.current = birth.chart
      showTransits(shownReturn ? shownReturn.instant : Math.floor(Date.now() / 60000) * 60000, birth)
      if (shownReturn) setSelectedKey(bodyKey(shownReturn.found.body))
      setChoosingPair(false)
      return
    }
    if (next === 'one') {
      setChoosingPair(false)
      if (natal && shownReturn) showReturnAlone()
      else if (natal) showBirthAlone()
      return
    }
    touched.current = true
    setChoosingPair(true)
    if (secondComplete && firstIsComplete()) return showPair(momentOfForm(), secondRecord())
    setFormOpen(true)
    if (natal) showBirthAlone()
  }

  // The life periods are transits, so they need a birth chart. When it is the sky of today, the form opens for the birth date.
  function showPeriods() {
    if (hasTransits && beside === 'periods') return closeBeside()
    if (!hasTransits) changeMode('transits', 'transits', birthInstant != null && Math.abs(birthInstant - Date.now()) > 86400000)
    if (phone) panes.put('periods', 'bottom')
    else if (skyBeside.fits) setBeside('periods')
    else setPeriodsOpen(true)
  }

  // To a day of a period, with its aspect lit up on the wheel.
  function goToPeriod(instant, { body, aspect, point }) {
    if (moving !== 'transits') chooseMoving('transits')
    jumpTo(instant)
    const key = aspectKey({ type: aspect, planet1: body, planet2: ANGLE_NAMES.includes(point) ? point : natalName(point) })
    setSelectedKey(key)
    setHighlighted([key])
  }

  async function loadPeriods(start, end, signal) {
    const iso = instant => new Date(instant).toISOString().replace('Z', '+00:00')
    const { lat, lon, placeUnknown, timeUnknown } = natal.moment
    const params = { birth: iso(birthInstant), start: iso(start), end: iso(end), zodiac: natal.data.meta.zodiac, has_time: !timeUnknown, ...(!placeUnknown && { lat, lon }) }
    const response = await fetch(`${API_BASE}/api/periods?${new URLSearchParams(params)}`, { signal })
    if (!response.ok) throw new Error('Periods not found')
    return (await response.json()).periods
  }

  // A person chosen in one of the two rows of a synastry.
  async function pickPerson(row, id) {
    setError('')
    try {
      const record = await findPerson(id)
      if (row === 'first') {
        fillForm(record)
        if (latestSecond.current) showPair(momentOfForm(), latestSecond.current)
        else showMoment(momentOfForm())
      } else {
        setSecond(secondFrom(record))
        if (firstIsComplete()) showPair(momentOfForm(), record)
      }
    } catch (err) {
      setError(err.message)
    }
  }

  // The houses are always those of the first person, so the two can change places.
  function swapPair() {
    if (!ready || !form.current.reportValidity()) return
    const first = birthPerson.current || { person: null, city: manual ? null : city, moment: momentOfForm() }
    fillForm(secondRecord())
    setSecond(secondFrom(first))
    showPair({ ...secondRecord().moment, chart: {} }, first)
  }

  const editSecond = change => setSecond(before => ({ ...before, record: null, ...change }))

  // Puts a chart into the row of the birth. One entered by hand has no person.
  function fillForm(next) {
    putPerson(next.person ? next : null)
    const { moment, city: birthCity } = next
    const byCoordinates = !birthCity && !moment.placeUnknown
    setManual(byCoordinates)
    setCity(birthCity)
    setDatetime(moment.datetime)
    setTimeUnknown(moment.timeUnknown)
    setRepeatedHourOffset(moment.offset)
    if (byCoordinates) {
      setLatitude(String(moment.lat))
      setLongitude(String(moment.lon))
      setUtcOffset(moment.offset)
    }
  }

  function showPerson(next, transits) {
    fillForm(next)
    if (transits) showTransits(Math.floor(Date.now() / 60000) * 60000)
    else showMoment(momentOfForm())
  }

  function saveOwn(name) {
    const { datetime, offset, lat, lon, place } = momentOfForm()
    const saved = saveChart({ name, datetime, offset, lat: Number(lat), lon: Number(lon), place, timeUnknown, city: manual ? null : city })
    if (!saved) {
      setError('This browser does not allow saving charts.')
      return false
    }
    if (pairForm) pickPerson('first', saved.id)
    else findPerson(saved.id).then(next => showPerson(next, Boolean(natal)))
    return true
  }

  function changeTimeUnknown() {
    putPerson(null)
    if (timeUnknown) setDatetime('')
    setTimeUnknown(!timeUnknown)
  }

  function showNow(place, instant) {
    const now = instant == null ? nowIn(place.timezone) : clockAt(instant, { timeZone: place.timezone })
    putPerson(null)
    setTimeUnknown(false)
    setManual(false)
    setCity(place)
    setDatetime(now.datetime)
    setRepeatedHourOffset(now.offset)
    showMoment({ chart: {}, ...now, lat: place.latitude, lon: place.longitude, place: cityLabel(place), clock: { timeZone: place.timezone } })
  }

  // The person's own city, or else the main one of the time zone. Null when neither can be found.
  async function findOwnCity() {
    let place = await inThisLanguage(myCity)
    if (place && place !== myCity && saveMyCity(place)) setMyCity(place)
    if (!place && await locationAlreadyAllowed()) place = await locate().then(fetchCurrentCity).catch(() => null)
    return place || fetchCurrentCity({ tz: Intl.DateTimeFormat().resolvedOptions().timeZone }).catch(() => null)
  }

  // Takes the person or event off the wheel, with the transits or returns of that chart, and shows the sky of now.
  // A saved chart stays saved.
  async function clearPerson() {
    haltWheel()
    setLine({ instant: shownMoment.current.instant, clock: shownMoment.current.clock }) // stops the timeline
    const id = lastRun.current
    setError('')
    setLoading(true)
    const place = await findOwnCity()
    if (id !== lastRun.current) return // something else has been chosen meanwhile
    if (!place) {
      setLoading(false)
      setError(locationErrorText({}))
      return
    }
    showOnly(null)
    showNow(place)
  }

  // Of the two people of a synastry, the other one stays, as one chart.
  function clearFirst() {
    const rest = natal.second
    showOnly(rest)
    fillForm(rest)
    showMoment({ ...rest.moment, chart: {} })
  }

  function clearSecond() {
    showOnly(person)
    showBirthAlone()
  }

  // One chart from now on. The address follows, or else whoever was cleared would be back when the page is loaded again.
  function showOnly(rest) {
    setBeside(id => id === 'first' || id === 'second' ? null : id)
    wantedNatal.current = null
    chooseMoving('transits')
    setLatestReturn(null)
    setChoosingPair(false)
    setSecond(NO_SECOND)
    window.history.replaceState(null, '', rest?.event ? eventAddress(rest.event.id) : rest?.person ? chartAddress(rest.person.id) : '/cosmogram')
  }

  // Open with the sky as it is now, in the person's own city as far as it is known.
  useEffect(() => {
    let closed = false
    async function open() {
      if (chartBefore) {
        setLoading(true)
        const done = await reopen(chartBefore).then(() => true, () => false)
        if (done || closed) return
      }
      const asked = askedInAddress()
      if (asked.person || asked.event) {
        setLoading(true)
        try {
          const found = asked.event ? findEvent(asked.event) : await findPerson(asked.person)
          const other = asked.second && await findPerson(asked.second)
          if (closed || touched.current) return
          if (other) {
            fillForm(found)
            setSecond(secondFrom(other))
            setChoosingPair(true)
            showPair(momentOfForm(), other)
          } else {
            if (asked.transits) chooseMoving(asked.moving)
            showPerson(found, asked.transits)
            setBeside('first')
          }
          return
        } catch (err) {
          if (closed) return
          setLoading(false)
          setError(err.message)
          setFormOpen(true)
          return
        }
      }
      const place = await findOwnCity()
      if (closed || touched.current) return
      if (!place) return setFormOpen(true)
      showNow(place, asked.instant)
      if (asked.comet) setSelectedKey(bodyKey(cometName(asked.comet)))
    }
    open()
    return () => { closed = true }
  }, [])

  // The page is about to be loaded again, in another language.
  function keepForReload() {
    if (!data) return
    const now = shownMoment.current
    const kept = record => record.event ? { event: record.event.id } : record.person ? { person: record.person.id } : { person: null, city: record.city && { ...record.city, language }, moment: { ...record.moment, chart: undefined, second: undefined } }
    keepChart({
      first: kept(person || { city: manual ? null : city, moment: natal ? natal.moment : shownReturn ? momentAt(origin) : now }),
      second: natal?.second && kept(natal.second),
      transits: Boolean(natal), moving, instant: now.instant, zodiac, houseSystem, orbs, latestReturn: shownReturn, returnBody,
    })
  }

  async function reopen(kept) {
    const find = async record => {
      if (record.event) return findEvent(record.event)
      if (record.person) return findPerson(record.person)
      const known = await inThisLanguage(record.city)
      return { ...record, city: known, moment: known ? { ...record.moment, place: cityLabel(known) } : record.moment }
    }
    const [first, other] = await Promise.all([find(kept.first), kept.second && find(kept.second)])
    wantedZodiac.current = kept.zodiac
    wantedHouses.current = kept.houseSystem
    setZodiac(kept.zodiac)
    setHouseSystem(kept.houseSystem)
    if (kept.orbs?.one?.conjunction) setOrbs({ ...USUAL_ORBS, ...kept.orbs })
    if (kept.returnBody) setReturnBody(kept.returnBody)
    setLatestReturn(kept.latestReturn || null)
    fillForm(first)
    const moment = { ...first.moment, chart: {} }
    if (other) {
      setSecond(secondFrom(other))
      setChoosingPair(true)
      showPair(moment, other)
    } else if (kept.transits) {
      if (kept.moving in MOVING) chooseMoving(kept.moving)
      showTransits(kept.instant, moment)
    }
    else showMoment({ ...moment, ...clockAt(kept.instant, moment.clock), origin: kept.latestReturn?.birth })
  }

  async function showMyCity() {
    touched.current = true
    setError('')
    if (myCity) return showNow(myCity)
    setLocating(true)
    try {
      showNow(await fetchCurrentCity(await locate()))
    } catch (err) {
      setError(locationErrorText(err))
    } finally {
      setLocating(false)
    }
  }

  function rememberCity() {
    if (saveMyCity(city)) setMyCity(city)
    else setError('This browser does not allow saving the city.')
  }

  // Without the hour of birth there is only the World view, and it stays when time is moved from there.
  function chooseView(birth) {
    if (birth.timeUnknown && chosenView === 'local') {
      setView('world')
      leftLocal.current = true
    } else if (!birth.timeUnknown && leftLocal.current) {
      setView('local')
      leftLocal.current = false
    }
  }

  function showMoment(moment) {
    chooseView(wantedNatal.current || moment)
    lastMoment.current = moment
    nextMoment.current = null
    dropPull()
    setSkyGoal(null)
    setSelectedKey(bodyKey('Sun'))
    run()
  }

  // The same moment again, not whatever has been typed into the form since.
  function runAgain() {
    if (nextMoment.current) lastMoment.current = nextMoment.current
    nextMoment.current = null
    run()
  }

  function changeZodiac(next) {
    if (next === zodiac) return
    wantedZodiac.current = next
    setZodiac(next)
    runAgain()
  }

  function chooseMoving(next) {
    wantedMoving.current = next
    setMoving(next)
  }

  function changeMoving(next) {
    if (next === moving) return
    chooseMoving(next)
    runAgain()
  }

  function changeHouseSystem(next) {
    if (next === houseSystem) return
    wantedHouses.current = next
    setHouseSystem(next)
    runAgain()
  }

  const momentAt = instant => ({ ...shownMoment.current, ...clockAt(instant, shownMoment.current.clock) })

  // The timeline can pass many moments a second. Only the newest one is kept, and one chart
  // is asked for at a time, so the server is not flooded and charts cannot come out of order.
  // The wheel glides for at least `stepTime`, or for exactly `glideTime` when that is given.
  function travelTo(instant, { stepTime = 0, glideTime } = {}) {
    dropPull()
    return travel({ ...momentAt(instant), stepTime, glideTime })
  }

  async function travel(moment) {
    touched.current = true
    nextMoment.current = moment
    if (travelling.current) return
    travelling.current = true
    let shownAt = 0
    while (nextMoment.current) {
      lastMoment.current = nextMoment.current
      const { stepTime, glideTime } = nextMoment.current
      nextMoment.current = null
      const pause = wait(TRAVEL_PAUSE)
      // The wheel moves for about as long as the next chart takes to come, so it does not stop in between.
      await run(() => {
        const now = performance.now()
        const ms = glideTime ?? Math.max(stepTime * 1.05, Math.min(500, Math.max(220, (now - shownAt) * 1.15)))
        shownAt = now
        return ms
      })
      await pause
    }
    travelling.current = false
  }

  // Moves time by moving a planet: the server finds when it stands `turn` degrees from where it was
  // taken. The planet stays under the finger, and the others follow with their charts.
  // With a place, the Ascendant and houses stay where they are, which puts the planet up to half a day's
  // motion off. That is too much for the Moon, so for it the wheel turns to the new Ascendant at the end.
  function pullPlanet(name, turn, last) {
    if (!pull.current || pull.current.released) {
      if (last || loading) return
      haltWheel()
      const moment = shownMoment.current
      pull.current = {
        name, moment, longitude: chart.planets.find(planet => planet.name === name).longitude,
        still: view === 'local' && name === 'Moon' && !natal ? data : null,
      }
      setLine({ instant: moment.instant, clock: moment.clock }) // stops the timeline
    }
    const { moment, longitude, still, stopped } = pull.current
    if (last) pull.current.released = true
    if (stopped) return
    setPulled({ name, longitude: longitude + turn, still })
    travel({
      ...moment,
      pull: { body: name, turn: turn.toFixed(3), keep_horizon: view === 'local' && !still && !natal, last },
      glideTime: last ? (still ? TURN_BACK_TIME : LET_GO_TIME) : undefined,
    })
  }

  // Something else has set the time. A pointer that is still down does not take it back.
  function dropPull() {
    if (pull.current) pull.current.stopped = true
    setPulled(null)
  }

  // Stops the wheel where it is and forgets the charts it was going to.
  function haltWheel() {
    nextMoment.current = null
    lastRun.current++
    travelRequest.current?.abort()
    wheel.current.halt()
  }

  // The form follows, so that “Calculate” does not jump back. With transits it keeps the birth.
  function settleAt(instant) {
    restingAt.current = instant
    if (shownNatal.current || birthPerson.current) return
    putIntoForm(momentAt(instant), false)
  }

  function putIntoForm({ datetime, offset }, unknown) {
    setDatetime(datetime)
    setTimeUnknown(unknown)
    if (manual) setUtcOffset(offset)
    else setRepeatedHourOffset(offset)
  }

  function jumpTo(instant) {
    setSkyGoal(null)
    setLine({ instant, clock: shownMoment.current.clock })
    settleAt(instant)
    travelTo(instant)
  }

  // Eclipses, solstices and equinoxes are short, so with steps of a day or more they are easily passed by.
  // `kind` is 'eclipse', 'season' or 'comet'.
  async function goToEvent(kind, direction) {
    const from = restingAt.current
    setSearching(true)
    setError('')
    try {
      const params = new URLSearchParams({ dt: new Date(from).toISOString().replace('Z', '+00:00'), backwards: direction < 0 })
      const response = await fetch(`${API_BASE}/api/${EVENT_ADDRESS[kind]}?${params}`, { signal: AbortSignal.timeout(TRAVEL_TIMEOUT) })
      const found = await response.json()
      if (!response.ok) throw new Error(typeof found.detail === 'string' ? found.detail : NOT_FOUND)
      if (restingAt.current !== from) return // the person has gone elsewhere meanwhile
      if (found.comet) return goToComet(found.comet, found.perihelion_utc)
      jumpTo(Date.parse(found.greatest_utc || found.exact_utc))
      setSelectedKey(bodyKey(found.body || 'Sun'))
      setBeside(kind)
    } catch (err) {
      setError(err.name === 'TimeoutError' ? 'The server did not answer in time. Try again.' : err.message || NOT_FOUND)
    } finally {
      setSearching(false)
    }
  }

  // Returns are counted from the birth chart, or without one from the moment that the chart was calculated for.
  async function askReturns(address, body, more, signal) {
    const iso = instant => new Date(instant).toISOString().replace('Z', '+00:00')
    const times = Object.fromEntries(Object.entries(more).map(([name, value]) => [name, typeof value === 'number' ? iso(value) : value]))
    const response = await fetch(`${API_BASE}/api/${address}?${new URLSearchParams({ birth: iso(birthInstant), body, zodiac, ...times })}`, { signal })
    const found = await response.json()
    if (!response.ok) throw new Error(typeof found.detail === 'string' ? found.detail : NOT_FOUND)
    return found
  }

  async function goToNextReturn(direction) {
    const from = restingAt.current
    setSearching(true)
    setError('')
    try {
      const found = await askReturns('return', returnBody, { dt: from, backwards: direction < 0 }, AbortSignal.timeout(TRAVEL_TIMEOUT))
      if (restingAt.current === from) goToReturn(found) // or else the person has gone elsewhere meanwhile
    } catch (err) {
      setError(err.name === 'TimeoutError' ? 'The server did not answer in time. Try again.' : err.name === 'SyntaxError' ? NOT_FOUND : err.message || NOT_FOUND)
    } finally {
      setSearching(false)
    }
  }

  // Alone on the wheel, a return has houses of its own. The form stays with the birth.
  function goToReturn(found) {
    const instant = Date.parse(found.exact_utc)
    setError('')
    chooseMoving('transits')
    // A date that has been typed but not calculated yet is not lost.
    const typed = datetime !== momentAt(restingAt.current).datetime && datetime !== momentAt(origin).datetime
    jumpTo(instant)
    if (!natal && !birthPerson.current) {
      if (typed) putIntoForm({ datetime, offset: manual ? utcOffset : cityOffset }, timeUnknown)
      else putIntoForm(momentAt(origin), Boolean(shownMoment.current.timeUnknown))
    }
    setLatestReturn({ found, instant, birth: birthInstant, zodiac })
    setSelectedKey(bodyKey(found.body))
  }

  async function loadEclipseOnEarth(greatest, signal) {
    const response = await fetch(`${API_BASE}/api/eclipse/earth?${new URLSearchParams({ dt: greatest })}`, { signal })
    if (!response.ok) throw new Error('Eclipse not found')
    return response.json()
  }

  async function loadRealSky(from) {
    const dt = new Date(from).toISOString().replace('Z', '+00:00')
    const response = await fetch(`${API_BASE}/api/real-sky?${new URLSearchParams({ dt })}`, { signal: AbortSignal.timeout(TRAVEL_TIMEOUT) })
    if (!response.ok) throw new Error('Sky not found')
    return response.json()
  }

  async function loadWeather(day) {
    const response = await fetch(`${API_BASE}/api/weather?${new URLSearchParams(day)}`, { signal: AbortSignal.timeout(2 * TRAVEL_TIMEOUT) })
    if (!response.ok) throw new Error('Weather not found')
    return response.json()
  }

  async function loadSynchronies({ day, start, end, zodiac, place }) {
    const iso = instant => new Date(instant).toISOString().replace('Z', '+00:00')
    const response = await fetch(`${API_BASE}/api/synchronies?${new URLSearchParams({ day, start: iso(start), end: iso(end), zodiac, lang: language, ...(place && { lat: place.latitude, lon: place.longitude }) })}`, { signal: AbortSignal.timeout(2 * TRAVEL_TIMEOUT) })
    if (!response.ok) throw new Error('Synchronies not found')
    return response.json()
  }

  // To an event of the sky, with what it is about lit up on the wheel. In transits its planets are those of that day.
  function goToSky(event) {
    const { kind, instant, comet, body, planet1, planet2, type } = event
    if (kind === 'paran') return goToParan(event)
    if (comet) return goToComet(comet, new Date(instant).toISOString())
    jumpTo(instant)
    if ((kind === 'aspect' || kind === 'slow') && !natal) {
      const key = aspectKey({ type, planet1, planet2 })
      setSelectedKey(key)
      setHighlighted([key])
    } else setSelectedKey(bodyKey(planet1 || body || (kind === 'phase' ? 'Moon' : 'Sun')))
  }

  async function loadOldWeather({ at, local, lat, lon }) {
    const dt = new Date(at).toISOString().replace('Z', '+00:00')
    const response = await fetch(`${API_BASE}/api/old-weather?${new URLSearchParams({ dt, lat, lon, day: julianDayOf(local) })}`, { signal: AbortSignal.timeout(TRAVEL_TIMEOUT) })
    if (!response.ok) throw new Error('Old weather not found')
    return response.json()
  }

  // For the hall of ancient skies.
  async function loadSkyYear(from) {
    const dt = new Date(from).toISOString().replace('Z', '+00:00')
    const response = await fetch(`${API_BASE}/api/chinese-sky?${new URLSearchParams({ dt })}`, { signal: AbortSignal.timeout(TRAVEL_TIMEOUT) })
    if (!response.ok) throw new Error('Sky not found')
    return response.json()
  }

  async function loadChineseYears(first) {
    const response = await fetch(`${API_BASE}/api/chinese-years?${new URLSearchParams({ first })}`, { signal: AbortSignal.timeout(TRAVEL_TIMEOUT) })
    if (!response.ok) throw new Error('Years not found')
    return response.json()
  }

  async function loadPleiades(place) {
    const [lat, lon] = place.split(',')
    const response = await fetch(`${API_BASE}/api/pleiades?${new URLSearchParams({ lat, lon })}`, { signal: AbortSignal.timeout(2 * TRAVEL_TIMEOUT) })
    if (!response.ok) throw new Error('Days not found')
    return (await response.json()).years
  }

  // For the Jyotish chart.
  async function askJyotish(address, params, instant) {
    const dt = new Date(instant).toISOString().replace('Z', '+00:00')
    const response = await fetch(`${API_BASE}/api/${address}?${new URLSearchParams({ dt, ...params })}`, { signal: AbortSignal.timeout(TRAVEL_TIMEOUT) })
    if (!response.ok) throw new Error('Chart not found')
    return response.json()
  }

  const loadJyotish = ({ instant, latitude, longitude }) => askJyotish('jyotish', { lat: latitude, lon: longitude }, instant)

  async function loadCycle(body, instant, zodiac, signal) {
    const dt = new Date(instant).toISOString().replace('Z', '+00:00')
    const response = await fetch(`${API_BASE}/api/planet-cycle?${new URLSearchParams({ dt, body, zodiac })}`, { signal })
    if (!response.ok) throw new Error('Cycle not found')
    return response.json()
  }

  async function loadEclipses(from, to, signal) {
    const iso = instant => new Date(instant).toISOString().replace('Z', '+00:00')
    const response = await fetch(`${API_BASE}/api/eclipses?${new URLSearchParams({ start: iso(from), end: iso(to) })}`, { signal })
    if (!response.ok) throw new Error('Eclipses not found')
    return (await response.json()).eclipses
  }

  // What happens on the horizon of the chart's place. `list` is 'parans' or 'risings'.
  async function loadFromHorizon(list, from, to, signal) {
    const iso = instant => new Date(instant).toISOString().replace('Z', '+00:00')
    const { lat, lon } = shownMoment.current
    const response = await fetch(`${API_BASE}/api/${list}?${new URLSearchParams({ start: iso(from), end: iso(to), lat, lon })}`, { signal })
    if (!response.ok) throw new Error('Not found')
    return response.json()
  }

  // `items` are the bodies and stars that something happens to, the one to look at first: { name, said }.
  function goToRising(utc, items) {
    setError('')
    jumpTo(Date.parse(utc))
    setSkyGoal({ instant: Date.parse(utc), items, chosen: items[0].name })
    selectFromSky(items[0].name)
    setBeside(null)
    if (phone) panes.put('sky', 'bottom')
    else if (skyBeside.fits) skyBeside.setShown(true)
  }

  const selectFromSky = name => setSelectedKey(stars.some(star => star.name === name) ? starKey(name) : bodyKey(name))

  // Whoever chooses a paran with a star looks for the star.
  function goToParan({ body1, angle1, body2, angle2, star, middle_utc }) {
    const items = [{ name: body1, said: angle1 }, { name: body2, said: angle2 }]
    goToRising(middle_utc, star ? items.reverse() : items)
  }

  function pointSky(name) {
    setSkyGoal({ ...skyGoal, chosen: name })
    if (name) selectFromSky(name)
  }

  async function loadComets(signal) {
    const response = await fetch(`${API_BASE}/api/comets`, { signal })
    if (!response.ok) throw new Error('Comets not found')
    return (await response.json()).comets
  }

  // The comet is put on the wheel for this visit, even where it was too faint for the naked eye.
  function goToComet(id, perihelion) {
    setError('')
    setCometChoice(choice => ({ ...choice, off: [], visited: { id, instant: Date.parse(perihelion) } }))
    jumpTo(Date.parse(perihelion))
    setSelectedKey(bodyKey(cometName(id)))
  }

  function goToEclipse({ body, greatest_utc }) {
    setError('')
    jumpTo(Date.parse(greatest_utc))
    setSelectedKey(bodyKey(body))
    setBeside('eclipse')
  }

  async function fetchChart(params, travels) {
    const request = new AbortController()
    if (travels) travelRequest.current = request
    const timer = travels && setTimeout(() => request.abort(new DOMException('No answer', 'TimeoutError')), TRAVEL_TIMEOUT)
    try {
      const ask = query => fetch(API_BASE + '/api/cosmogram?' + query, { signal: request.signal })
      let response = await ask(params)
      // The rest of the chart does not depend on the houses, so it is shown with those that exist everywhere.
      if (!response.ok && failsNearPoles(params.get('house_system'), params.get('lat'))) {
        const everywhere = new URLSearchParams(params)
        everywhere.set('house_system', 'W')
        response = await ask(everywhere)
      }
      const payload = await response.json()
      if (!response.ok) throw new Error(payload.detail || 'Calculation failed')
      const recent = recentCharts.current
      recent.set(params.toString(), payload)
      if (recent.size > RECENT_CHARTS) recent.delete(recent.keys().next().value)
      return payload
    } finally {
      clearTimeout(timer)
    }
  }

  // `glideTime` is given when the timeline moves: it says for how long the wheel glides to the new chart.
  async function run(glideTime) {
    let moment = lastMoment.current
    const id = ++lastRun.current
    if (!glideTime) setLoading(true)
    setError('')
    try {
      const zodiac = wantedZodiac.current
      const houses = wantedHouses.current
      const birth = wantedNatal.current
      // Around a birth chart, the houses of the other moment are not shown. Whole Sign can be calculated everywhere.
      const params = chartParams(moment, zodiac, birth ? 'W' : houses)
      const direction = birth && !moment.second && wantedMoving.current !== 'transits' ? wantedMoving.current : null
      if (direction) {
        params.set('birth', localIso(birth.datetime, birth.offset))
        params.set('directed', direction)
      }
      if (moment.pull) {
        params.set('body', moment.pull.body)
        params.set('turn', moment.pull.turn)
        params.set('keep_horizon', moment.pull.keep_horizon)
      }
      const previousNatal = shownNatal.current
      const sameNatal = previousNatal?.moment === birth && previousNatal?.zodiac === zodiac && previousNatal?.houseSystem === houses
      const [payload, natalData] = await Promise.all([
        (glideTime && recentCharts.current.get(params.toString())) || fetchChart(params, glideTime),
        birth && (sameNatal ? previousNatal.data : fetchChart(chartParams(birth, zodiac, houses))),
      ])
      if (id !== lastRun.current) return
      if (direction && !payload.directed) throw new Error('The server is being updated. Try again in a few minutes.')
      const other = moment.second || null
      if (!birth || !sameNatal || previousNatal.second !== other) {
        shownNatal.current = birth && { moment: birth, zodiac, houseSystem: houses, data: natalData, second: other }
        setNatal(shownNatal.current)
      }
      if (Boolean(birth) !== Boolean(previousNatal)) switchTransitLook(Boolean(birth), payload)
      const previous = shownMoment.current
      const instant = Date.parse(payload.timestamp_utc)
      const lastPull = moment.pull?.last
      if (moment.pull) {
        moment = { ...moment, ...clockAt(instant, moment.clock), pull: undefined }
        lastMoment.current = moment
        setLine({ instant, clock: moment.clock })
      }
      // A new chart starts without highlights; another zodiac or time is still the same chart.
      if (previous?.chart !== moment.chart) {
        setHighlighted([])
        if (!choosingSecond.current && keepFormFor.current !== moment.chart) setFormOpen(false)
        setOrigin(moment.origin ?? instant)
        restingAt.current = instant
        setLine({ instant, clock: moment.clock })
      }
      shownMoment.current = { ...moment, instant, zodiac: payload.meta.zodiac, houseSystem: houses, moving: wantedMoving.current }
      setMotion(glideTime ? { ms: glideTime() } : null)
      setData(payload)
      setZodiac(payload.meta.zodiac)
      setTypedTransit(null)
      setCaption({ local: localOf(moment.datetime), offset: moment.offset, place: moment.place, placeUnknown: moment.placeUnknown, timeUnknown: moment.timeUnknown })
      if (lastPull) {
        setPulled(null)
        settleAt(instant)
      }
    } catch (err) {
      if (id !== lastRun.current) return
      dropPull()
      if (!shownMoment.current) setFormOpen(true)
      setError(err.name === 'TimeoutError' ? 'The server did not answer in time. Try again.' : err.message || 'Unable to calculate cosmogram')
      // The chart on the screen has not changed, so the choice of zodiac and houses and the timeline go back to it.
      nextMoment.current = null
      lastMoment.current = shownMoment.current
      wantedNatal.current = shownNatal.current?.moment || null
      if (shownMoment.current) {
        wantedZodiac.current = shownMoment.current.zodiac
        setZodiac(wantedZodiac.current)
        wantedHouses.current = shownMoment.current.houseSystem
        setHouseSystem(wantedHouses.current)
        chooseMoving(shownMoment.current.moving)
        setLine({ instant: shownMoment.current.instant, clock: shownMoment.current.clock })
        if (glideTime) {
          setMotion({ ms: 250 }) // the wheel may have been stopped on the way
          settleAt(shownMoment.current.instant)
        }
      }
    } finally {
      if (id === lastRun.current) setLoading(false)
    }
  }

  // Two rows of planets need the room of the stars, so these are off until they are switched on.
  // What was switched off among the planets is so in both rows, and comes back as it was.
  function switchTransitLook(on, { stars }) {
    if (on) {
      beforeTransits.current = { hidden, hiddenStars }
      setHidden([...hidden, ...hidden.filter(name => !ANGLE_NAMES.includes(name)).map(natalName)])
      setHiddenStars(stars.map(star => star.name))
    } else {
      setHidden(beforeTransits.current.hidden)
      setHiddenStars(beforeTransits.current.hiddenStars)
    }
  }

  // Manual entry starts from the chosen city, so it can be used to fine-tune it.
  function switchMode() {
    putPerson(null)
    if (!manual && city) {
      setLatitude(String(city.latitude))
      setLongitude(String(city.longitude))
      if (cityOffset) setUtcOffset(cityOffset)
    }
    setManual(!manual)
  }

  const isSkyKnown = data && !isPair && !caption.placeUnknown
  const chartPlace = data && !caption.placeUnknown ? { name: caption.place, latitude: Number(shownMoment.current.lat), longitude: Number(shownMoment.current.lon) } : null
  const weatherPlace = isPair ? null : chartPlace
  const weather = useWeather({ place: weatherPlace, local: caption?.local, clock: line?.clock, load: loadWeather })
  const sky = isSkyKnown && {
    instant: Date.parse(data.timestamp_utc), clock: line.clock, zodiac, houseSystem: houseSystemShown, brightness, load: loadRealSky, show: skyShow,
    place: chartPlace,
  }
  // What the ancient instruments are set for. Some of them need no place, and some no hour.
  const hallChart = data && !isPair ? {
    instant: Date.parse(data.timestamp_utc), clock: line.clock, place: sky ? sky.place : null, time: Boolean(natal || !dayOnly), mansions: data.mansions?.chinese,
  } : null
  // Around a birth chart, the wheel has the planets of another day.
  const birthMoment = natal ? natal.moment : shownMoment.current
  const jyotishBirth = data && !isPair ? {
    instant: Date.parse((natal?.data || data).timestamp_utc), clock: natal ? natal.moment.clock : line.clock, name: person?.person.name,
    latitude: Number(birthMoment.lat), longitude: Number(birthMoment.lon), hasTime: !dayOnly, hasPlace: !birthMoment.placeUnknown,
  } : null
  const jyotishDay = natal && data ? Date.parse(data.timestamp_utc) : null

  function openPoles(inEgypt) {
    setPolesInEgypt(inEgypt)
    poles.enter()
  }

  // What is on the wheel, as text for a file or for copying.
  function textOfChart() {
    const { lat, lon } = shownMoment.current
    const note = directedNote || (shownReturn ? returnNote(shownReturn.found) : undefined)
    const here = { ...caption, lat, lon, timeUnknown: natal ? outerDayOnly : dayOnly, note }
    const own = { title: isPair ? secondName : MOVING[moving].label, name: isPair ? secondName : person?.person.name, moment: here, planets, mansions: chart.mansions, unsure: natal ? outerUnsure : dayOnly }
    const birth = natal && {
      title: isPair ? firstName : person?.event ? 'Event' : 'Birth', name: isPair ? firstName : person?.person.name,
      moment: { ...natal.moment, local: localOf(natal.moment.datetime), timeUnknown: dayOnly }, planets: natalPlanets, mansions: natal.data.mansions, unsure: dayOnly,
    }
    const housed = natal?.data || data
    const text = chartText({
      inner: birth || own, outer: birth && (isPair ? own : { ...own, name: null, moment: { local: caption.local, offset: caption.offset, note } }), pair, meta: data.meta, houseSystem: houseSystemShown,
      angles: angles && Object.fromEntries(Object.entries(angles).filter(([name]) => !hidden.includes(name.toUpperCase()))), houses: angles && housed.houses,
      points, unsurePoints: dayOnly, mansionRings, aspects: listedAspects, stars: stars.filter(star => !hiddenStars.includes(star.name)), starContacts: listedStarContacts, comets,
      source: `Synchro Observatory · JPL DE441 · ${window.location.origin}/cosmogram`,
    })
    const { moment } = birth || own
    return { name: fileName(isPair ? `${t(firstName)} — ${t(secondName)}` : t(person?.person.name || 'Synchro Observatory'), moment.local, moment.timeUnknown), text }
  }

  canShow.current = { sky: Boolean(sky), single: Boolean(data) && !isPair, birth: Boolean(hasTransits), weather: Boolean(weatherPlace) }

  // The upper row opens things beside the wheel, and again closes them. Where there is no room, they open large.
  const about = { first: person, second: natal?.second?.person ? natal.second : null } // of whom there is something to tell
  const beside = skyBeside.fits && data && (besideId in about ? about[besideId] : besideId === 'periods' ? hasTransits : !isPair) ? besideId : null
  const shows = id => phone ? Boolean(data) && Boolean(panes.whereIs(id)) : beside === id
  const besideOr = (id, openLarge) => phone && VIEWS_OF_PHONE[id] ? () => shows(id) ? panes.close(id) : panes.put(id, 'bottom') : skyBeside.fits ? () => setBeside(beside === id ? null : id) : openLarge
  const closeBeside = () => setBeside(null)
  const synchronies = useSynchronies({ wanted: Boolean(data) && !isPair && (shows('synchronies') || synchroniesOpen), local: caption?.local, clock: line?.clock, place: weatherPlace, zodiac: data?.meta.zodiac, load: loadSynchronies })
  const synchronyProps = data && !isPair && {
    synchronies, weather, planets: data.planets, clock: line.clock, brightness, disabled: loading, date: dateName(caption.local),
    onSky: goToSky, onInstant: jumpTo,
    onDay: midnight => jumpTo(instantOf(midnight + caption.local - midnightBefore(caption.local), line.clock)), // at the same hour
    onPerson: id => showFound(() => findPerson(id)),
    onEvent: ({ own, instant }) => natal ? jumpTo(instant) : showFound(() => findEvent(own.id)), // around a birth chart, the wheel goes to the day of the event
    onWeather: besideOr('weather', () => setWeatherOpen(true)),
  }
  const cycleProps = data && { instant: Date.parse(data.timestamp_utc), zodiac: data.meta.zodiac, clock: line.clock, brightness, loadCycle, onPick: jumpTo }

  const periodProps = hasTransits && {
    name: person?.person.name, birth: birthInstant, instant: Date.parse(data.timestamp_utc), zodiac: natal.data.meta.zodiac, clock: line.clock, dayOnly, brightness, disabled: loading, load: loadPeriods, onPick: goToPeriod,
  }

  const japanProps = jyotishBirth && {
    birth: jyotishBirth, day: jyotishDay, brightness, disabled: loading, onPick: instant => natal ? jumpTo(instant) : showTransits(instant),
  }

  // Under the wheel, and on a phone at the end of the details.
  const chartNotes = data && <>
    <div style={neutralPart(brightness)}><OldDateNote local={natal ? Math.min(caption.local, localOf(natal.moment.datetime)) : caption.local}/></div>
    <div style={neutralPart(brightness)} className="text-center mt-4 text-[8px] tracking-[0.18em] text-slate-600 uppercase">
      {natal ? <>{pair ? pair.inner : person?.event ? 'Event' : 'Birth'} {dateName(localOf(natal.moment.datetime))}{dayOnly ? ', time not known' : t` ${clockOf(localOf(natal.moment.datetime))} UTC${natal.moment.offset}`}</>
        : <>{dateName(caption.local)}{dayOnly ? ', time not known' : t` ${clockOf(caption.local)} UTC${caption.offset}`}</>} · {view === 'local'
        ? `${natal ? natal.moment.place : caption.place} · ${HOUSE_SYSTEM_LABELS[houseSystemShown] || houseSystemShown}`
        : 'World'}{natal && <> · {pair ? pair.outer : MOVING[directed?.kind || 'transits'].label} {dateName(caption.local)}{outerDayOnly ? ', time not known' : t` ${clockOf(caption.local)} UTC${caption.offset}`}</>}
      {directed && <> · {directedNote}</>} · {data.meta.zodiac}
      {data.meta.ayanamsha && ` · ${t(data.meta.ayanamsha.replace('_', ' '))} ${data.meta.ayanamsha_value.toFixed(4)}°`} · JPL DE441
    </div>
    <div style={neutralPart(brightness)}><ChartTextLinks make={textOfChart}/></div>
  </>

  // Those whose names stand in the line at the top.
  const onLine = (id, record, name, clear) => ({
    name, shown: beside === id || aboutOpen === id, saved: Boolean(record?.person && !record.event && isOwnChart(record.person.id)),
    onInfo: data && record ? besideOr(id, () => setAboutOpen(id)) : undefined,
    onClear: data && record ? clear : undefined,
  })
  const linePeople = pairForm
    ? [onLine('first', person, firstName, isPair ? clearFirst : clearPerson), ...(second.record || secondComplete ? [onLine('second', about.second, nameOf(second.record, 'Second'), clearSecond)] : [])]
    : person ? [onLine('first', person, person.person.name, clearPerson)] : []

  const aboutChart = (id, large) => {
    const record = about[id]
    const rest = id === 'first' ? {
      dayOnly, instant: Date.parse(data.timestamp_utc), onStage: isPair ? undefined : jumpTo,
      onPick: isPair ? undefined : id => showFound(() => findEvent(id)),
      addressOf: other => chartAddress(other, hasTransits && moving, natal?.second?.person?.id),
    } : { second: true, dayOnly: outerDayOnly, addressOf: other => person && !person.event ? chartAddress(person.person.id, false, other) : chartAddress(other) }
    return <AboutChart {...rest} record={record} large={large} brightness={brightness} disabled={loading}
      onOpenList={large || isPair ? undefined : () => setBeside(record.event ? 'events' : 'people')} onHide={large ? () => setAboutOpen(null) : closeBeside}/>
  }

  const eventProps = data && !isPair && {
    instant: Date.parse(data.timestamp_utc),
    place: line.clock,
    disabled: loading,
    searching,
    onEvent: goToEvent,
    onSeason: besideOr('season', () => setSeasonOpen(true)),
    seasonShown: beside === 'season',
    loadEclipses,
    onPickEclipse: goToEclipse,
    horizon: !caption.placeUnknown,
    stars,
    loadParans: async (...span) => (await loadFromHorizon('parans', ...span)).parans,
    onPickParan: goToParan,
    loadRisings: (...span) => loadFromHorizon('risings', ...span),
    onPickRising: ({ body, utc, said }) => goToRising(utc, [{ name: body, said }]),
    brightness,
  }
  const returnChoice = data && !isPair &&
    <ReturnChoice key={birthInstant} body={returnBody} onBodyChange={setReturnBody} birth={birthInstant} instant={Date.parse(data.timestamp_utc)} place={line.clock} zodiac={zodiac} dayOnly={Boolean((natal ? natal.moment : caption).timeUnknown)}
      disabled={loading} searching={searching} brightness={brightness} onJump={goToNextReturn} onPick={goToReturn}
      load={async (body, start, end, signal) => (await askReturns('returns', body, { start, end }, signal)).returns}/>
  const advice = adviceFor(mode, natal)
  const pages = { cycles: besideOr('cycles', cycles.enter), hall: besideOr('hall', hall.enter), poles: besideOr('poles', () => openPoles(false)), jyotish: besideOr('jyotish', jyotish.enter) }
  const timeline = data && !isPair && <Timeline brief={phone && Boolean(panes.bottom)} label={natal && MOVING[moving].label} slow={Boolean(directed)} dayOnly={!natal && dayOnly} start={line} place={line.clock} disabled={loading} isBehind={() => Boolean(nextMoment.current)} onMove={travelTo} onStop={settleAt} wheelAt={() => wheel.current.instant} haltWheel={haltWheel}
    onNow={() => jumpTo(Math.floor(Date.now() / 60000) * 60000)} onReturn={() => jumpTo(origin)}/>
  const pagesWithoutChart = { cycles: false, hall: !isPair && hall.enter, poles: false, jyotish: false, ...((data || loading) && { comets: false }) }
  const brightnessSlider = <BrightnessSlider value={brightnessPosition} onChange={changeBrightness}/>
  const tab = id => ({ id, pressed: sheet === id, onClick: () => { setFormOpen(!data); setSheet(sheet === id ? null : id) } })
  // On a phone each view stands in its part of the screen, and beside the wheel in the column.
  const hide = id => phone ? () => panes.close(id) : closeBeside
  const inPane = (id, view) => phone ? <Pane key={id} where={shows(id) ? panes.whereIs(id) : null} wheel={id === 'wheel'} brightness={brightness} onChoose={setMenuFor} onSwap={panes.swap}>{view}</Pane> : view

  // A person or an event from the small window takes the place of the chart, and the transits stay.
  async function showFound(find) {
    setError('')
    touched.current = true
    try {
      showPerson(await find(), Boolean(natal))
      if (skyBeside.fits) setBeside('first') // tells who it is
    } catch (err) {
      setError(err.message)
    }
  }

  const chartDetails = data && <>
      {selected && <SelectedCard selected={selected} pointOrb={pointOrb} chart={chart} moving={MOVING[directed?.kind || 'transits']} natalChart={natal?.data} pair={pair} dayOnly={dayOnly} outerDayOnly={outerUnsure} planets={planets} natalPlanets={natalPlanets} points={points} angles={angles} mansionRings={mansionRings} unequalNakshatras={mansionChoice.unequal}
        stars={stars.filter(star => !hiddenStars.includes(star.name))} starContacts={cardStarContacts} cometContacts={cometContacts} season={directed ? undefined : season} brightness={brightness}
        clock={line.clock} loadCycle={loadCycle} onPickMoment={jumpTo}/>}

      <section className="border border-white/10 rounded p-4 bg-white/[0.025]">
        <div className="text-[9px] tracking-[0.25em] text-slate-500 uppercase mb-3">{pair ? `${pair.outer} — ${pair.inner}` : natal ? MOVING[directed?.kind || 'transits'].list : 'Aspects'} · {listedAspects.length}</div>
        <div className="space-y-2 max-h-[30rem] overflow-auto">
          {orderedAspects.map((a,i)=><div key={i} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_2.25rem] items-center gap-2 text-[9px]">
            <span className={isOwn(a) ? 'text-slate-100' : 'text-slate-400'}>{a.planet1} — {plainName(a.planet2)}</span>
            <span className="flex items-center gap-1.5 text-slate-300 uppercase tracking-wider">
              <AstroGlyph name={a.type} size={14} reach={290} color={aspectColor(a.type, brightness)}/>
              {a.type}
            </span>
            <span className="text-end text-slate-100" style={isClose(a, chartOrbs[a.type]) ? { color: closeColor } : undefined}>{a.orb.toFixed(2)}°</span>
          </div>)}
          {!listedAspects.length && <div className="text-[9px] text-slate-600">No major aspects within selected orbs.</div>}
        </div>
      </section>

      {stars.some(star => !hiddenStars.includes(star.name)) && <section className="border border-white/10 rounded p-4 bg-white/[0.025]">
        <div className="text-[9px] tracking-[0.25em] text-slate-500 uppercase mb-3">Star conjunctions · orb {data.meta.star_orb}° · {listedStarContacts.length}</div>
        <div className="space-y-2">
          {listedStarContacts.map(c=><div key={c.star + c.body} className="flex items-center justify-between gap-2 text-[9px]">
            <span className="text-slate-400">{c.star} — {c.body}</span>
            <span className="text-slate-100" style={isClose(c, data.meta.star_orb) ? { color: closeColor } : undefined}>{c.orb.toFixed(2)}°</span>
          </div>)}
          {!listedStarContacts.length && <div className="text-[9px] text-slate-600">No stars within {data.meta.star_orb}° of a planet, node or angle.</div>}
        </div>
      </section>}
  </>

  return (
    <main className="min-h-screen max-sm:min-h-0 max-sm:h-[100dvh] max-sm:flex max-sm:flex-col text-slate-100" style={{background:`radial-gradient(ellipse at 50% 30%, ${neutral('#101b29', brightness)} 0%, ${neutral('#070e18', brightness)} 54%, ${neutral('#03070d', brightness)} 100%)`}}>
      <header style={neutralPart(brightness)} className="shrink-0 max-sm:w-full relative z-40 max-w-7xl mx-auto px-5 max-sm:px-3 pt-3 max-sm:pt-2 flex flex-wrap lg:flex-nowrap items-center gap-x-6 gap-y-2">
        <div className="shrink-0 max-sm:sr-only">
          <div className="text-[9px] tracking-[0.3em] text-slate-300 uppercase">Synchro Observatory</div>
          <h1 className="text-lg leading-6 tracking-[0.18em] text-white">COSMOGRAM</h1>
        </div>
        <div className="order-last w-full lg:order-none lg:w-auto lg:flex-1 min-w-0 flex items-center gap-4 max-sm:gap-1.5"><ChartLine buttonRef={formLine} people={linePeople} text={formText} disabled={loading} open={formOpen} onClick={() => setFormOpen(!formOpen)}/>
          {weatherPlace && <WeatherMark weather={weather} pressed={shows('weather')} onClick={besideOr('weather', () => setWeatherOpen(true))}/>}</div>
        {!phone && <>
          <div className="ms-auto shrink-0">{brightnessSlider}</div>
          <div className="shrink-0"><LanguageChoice onLeave={keepForReload}/></div>
        </>}
      </header>

      <div className="relative max-w-7xl mx-auto px-5 max-sm:px-3 pt-3 max-sm:pt-1 pb-5 max-sm:pb-[calc(var(--tabs)+env(safe-area-inset-bottom)+6px)] max-sm:w-full max-sm:flex-1 max-sm:min-h-0 max-sm:flex max-sm:flex-col">
        <form ref={form} id="chart-form" hidden={!formOpen} onSubmit={calculate} onInput={()=>{touched.current = true}}
          onInvalidCapture={() => { if (!formOpen) flushSync(() => setFormOpen(true)) }} // a field can only be pointed at when it is seen
          style={neutralPart(brightness)} className={(formOpen ? 'grid px-4 ' : 'px-4 ') + (data ? 'absolute z-[38] inset-x-5 max-sm:inset-x-3 top-2 shadow-2xl bg-[#0b1726] border-white/20' : 'relative z-[38] mb-4 bg-white/[0.025] border-white/10') + '  grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end py-4 rounded border'}>
          <div className={pairForm ? '' : 'lg:col-span-2'}>
            {pairForm ? <RowLabel name="First">inside the ring</RowLabel> : natal ? <RowLabel name={person?.event ? 'Event' : 'Birth'}>date, local time</RowLabel> : <span className={LABEL_CLASS}>Day, month, year, local time</span>}
            <DateTimeFields label={pairForm ? 'Date and local time, first person' : natal ? 'Birth date and local time' : undefined} value={datetime} timeUnknown={timeUnknown} onChange={edited(setDatetime)} className={INPUT_CLASS}/>
          </div>
          {manual ? <>
            <label className="block">
              <span className={LABEL_CLASS}>UTC offset at birthplace</span>
              <input required type="text" value={utcOffset} onChange={e=>edited(setUtcOffset)(e.target.value)}
                pattern="[+\-](0[0-9]|1[0-3]):[0-5][0-9](:[0-5][0-9])?|[+\-]14:00" placeholder="e.g. +02:00"
                title="Enter the UTC offset in force at the birthplace on that date, for example +02:00."
                className={INPUT_CLASS}/>
              <span className="block text-[8px] text-slate-600 mt-1">Enter the offset valid at the birthplace on that date. It is not necessarily your current computer's offset.</span>
            </label>
            <label className="block">
              <span className={LABEL_CLASS}>Latitude</span>
              <CoordinateInput limit={90} value={latitude} onChange={edited(setLatitude)}
                placeholder="e.g. 54.35" className={INPUT_CLASS}/>
            </label>
            <label className={'block ' + (hasTransits ? 'lg:col-span-2' : '')}>
              <span className={LABEL_CLASS}>Longitude</span>
              <CoordinateInput limit={180} value={longitude} onChange={edited(setLongitude)}
                placeholder="e.g. 18.65" className={INPUT_CLASS}/>
            </label>
          </> : <>
            <div className="lg:col-span-2">
              <span className={LABEL_CLASS}>City</span>
              <CitySearch city={city} onSelect={edited(setCity)} className={INPUT_CLASS}/>
            </div>
            <div className={hasTransits ? 'lg:col-span-2' : ''}>
              <span className={LABEL_CLASS}>Time zone on that date</span>
              <div aria-live="polite" className="min-h-[34px] flex items-center text-xs">
                <CityTimeZone city={city} datetime={datetime} lookup={lookup} offset={person?.moment.offset || cityOffset} onOffsetChange={edited(setRepeatedHourOffset)}/>
              </div>
            </div>
          </>}
          {pairForm && <div className="lg:col-span-2">
            <span className={LABEL_CLASS}>Person or my chart</span>
            <PersonSearch label="Find the first person" name={nameOf(person)} onPick={id=>pickPerson('first', id)} className={INPUT_CLASS}/>
          </div>}
          {pairForm && <fieldset data-second className="contents">
            <div>
              <RowLabel name="Second">outside the ring</RowLabel>
              <DateTimeFields label="Date and local time, second person" value={second.datetime} timeUnknown={second.timeUnknown} onChange={value=>editSecond({ datetime: value })} className={INPUT_CLASS}/>
            </div>
            <div className="lg:col-span-2">
              <span className={LABEL_CLASS}>City</span>
              {second.record && !second.city
                ? <div className="min-h-[34px] flex items-center gap-3 text-xs text-slate-200">{second.record.moment.place}
                  <button type="button" onClick={()=>editSecond({})} className="text-[10px] text-slate-400 underline underline-offset-2 hover:text-slate-100">Choose a city</button></div>
                : <CitySearch city={second.city} onSelect={value=>editSecond({ city: value })} className={INPUT_CLASS}/>}
            </div>
            <div>
              <span className={LABEL_CLASS}>Time zone on that date</span>
              <div aria-live="polite" className="min-h-[34px] flex items-center text-xs">
                {second.record ? <span className="text-slate-200">UTC{secondOffset}</span>
                  : <CityTimeZone city={second.city} datetime={second.datetime} lookup={secondLookup} offset={secondOffset} onOffsetChange={value=>editSecond({ offset: value })}/>}
              </div>
            </div>
            <div>
              <span className={LABEL_CLASS}>Person or my chart</span>
              <PersonSearch label="Find the second person" name={nameOf(second.record)} onPick={id=>pickPerson('second', id)} className={INPUT_CLASS}/>
            </div>
          </fieldset>}
          {hasTransits && <>
            <div className="lg:col-span-2">
              <RowLabel name={MOVING[moving].row}>date, your time</RowLabel>
              <DateTimeFields label={natal && moving !== 'transits' ? 'Date and time to move the chart to' : 'Transit date and time'} value={typedTransit ?? isoOf(caption.local)} onChange={setTypedTransit} className={INPUT_CLASS}/>
            </div>
            <div className="lg:col-span-3 min-h-[34px] flex items-center text-xs text-slate-500">UTC{caption.offset} · moves with the timeline</div>
          </>}
          <button disabled={loading || !ready || (pairForm && Boolean(second.city && second.datetime) && !secondComplete)} className="px-4 py-2 rounded text-[9px] tracking-[0.2em] uppercase border border-slate-400/30 text-slate-100 hover:bg-white/10 disabled:opacity-40">
            {loading?'Calculating…':'Calculate'}
          </button>
          <div className="sm:col-span-2 lg:col-span-6 flex flex-wrap gap-x-5 gap-y-2 text-[10px] text-slate-400">
            <button type="button" onClick={switchMode} className="underline underline-offset-2 hover:text-slate-100">
              {manual ? 'Choose a city instead' : 'Enter coordinates by hand'}
            </button>
            <button type="button" onClick={changeTimeUnknown} className="underline underline-offset-2 hover:text-slate-100">{pairForm && 'First: '}{person?.event ? (timeUnknown ? 'Enter the time' : 'Time not known') : timeUnknown ? 'Enter the time of birth' : 'Time of birth not known'}</button>
            {pairForm && <button type="button" onClick={()=>editSecond({ timeUnknown: !second.timeUnknown, ...(second.timeUnknown && { datetime: '' }) })} className="underline underline-offset-2 hover:text-slate-100">Second: {second.timeUnknown ? 'Enter the time of birth' : 'Time of birth not known'}</button>}
            {isPair && <button type="button" onClick={swapPair} disabled={loading} title="The houses and the Ascendant are those of the person inside the ring" className="underline underline-offset-2 hover:text-slate-100 disabled:opacity-40">Swap the two</button>}
            {!person && data && <SaveChart check={() => ready && firstIsComplete()} onSave={saveOwn} buttonClass="underline underline-offset-2 hover:text-slate-100 disabled:opacity-40">{pairForm ? 'Save the first chart' : 'Save this chart'}</SaveChart>}
            {!manual && !natal && !pairForm && city && <button type="button" onClick={()=>showNow(city)} className="underline underline-offset-2 hover:text-slate-100">Set to now</button>}
            {!natal && !pairForm && <button type="button" onClick={showMyCity} disabled={locating} className="underline underline-offset-2 hover:text-slate-100 disabled:opacity-40">
              {locating ? 'Finding your city…' : 'Now in my city'}
            </button>}
            {!manual && city && (isSameCity(city, myCity)
              ? <span role="status" className="text-slate-300">✓ This is your city</span>
              : <button type="button" onClick={rememberCity} className="underline underline-offset-2 hover:text-slate-100">Remember this city</button>)}
            {!manual && <span className="sm:ms-auto">Cities: <a href="https://www.geonames.org/" target="_blank" rel="noreferrer" className="underline underline-offset-2 hover:text-slate-100">GeoNames</a>, CC BY 4.0</span>}
          </div>
          {formFloats && error && <div className="sm:col-span-2 lg:col-span-6 text-red-300 text-xs">{error}</div>}
        </form>
        {phone ? advice && <p className="py-1 text-center text-[11px] text-slate-300">{advice}</p> : <TransitBar synchronies={synchronyProps ? { shown: beside === 'synchronies', onClick: besideOr('synchronies', () => setSynchroniesOpen(true)) } : null} mode={mode} natal={natal} moving={moving} disabled={loading || !ready} onChange={changeMode} onMovingChange={changeMoving} periodsShown={beside === 'periods'} onPeriods={showPeriods} japanShown={beside === 'japan'} onJapan={japanProps && besideOr('japan', () => setJapanOpen(true))} brightness={brightness}>
          {data && !isPair && <EventBar {...eventProps}
            first={<PageLinks label="People and events" only={['people', 'events']} beside={beside} open={{ people: besideOr('people'), events: besideOr('events') }}/>}>
            <PageLinks beside={beside} open={{ ...pages, people: false, events: false, comets: false }}/>
          </EventBar>}
          {(!data || isPair) && <PageLinks open={pagesWithoutChart}/>}
        </TransitBar>}
        {error && !formFloats && <div className="mt-4 p-3 border border-red-400/20 bg-red-400/5 text-red-300 text-xs">{error}</div>}

        {!data && !error && (
          <div className="text-center py-24 text-slate-600 text-[10px] tracking-[0.25em] uppercase">
            {loading ? 'Calculating…' : 'Choose a city to see the chart'}
          </div>
        )}

        {data && (
          <div className={phone ? 'flex-1 min-h-0 flex flex-col' : 'grid grid-cols-1 xl:grid-cols-[minmax(0,1.35fr)_minmax(300px,0.65fr)] gap-8 items-start ' + (error ? 'mt-4' : '')}>
            {inPane('wheel', <div className={phone ? 'h-full' : 'rounded border border-white/10 bg-black/10 p-2 sm:px-4 sm:pt-3 sm:pb-4'}>
              <CosmogramWheel phone={phone} menusOpen={sheet === 'wheel'} onMenusClose={closeSheet} menusEnd={brightnessSlider} natal={natal?.data} pair={pair} dayOnly={dayOnly} outerDayOnly={outerUnsure} orbs={chartOrbs} usualOrbs={USUAL_ORBS[chartKind]} onOrbsChange={next => setOrbs({ ...orbs, [chartKind]: next })}
                startCorner={returnChoice}
                moving={MOVING[directed?.kind || 'transits']}
                onTell={() => panes.put('details', 'bottom')}
                corner={sky && !(phone && panes.bottom) && <Suspense fallback={null}><SkyPorthole sky={sky} disabled={loading} pressed={skyBeside.fits ? skyBeside.shown : undefined}
                  title={skyBeside.shown ? 'Hide the small sky' : 'See the sky as it is above this place'} onClick={() => phone ? panes.put('sky', 'bottom') : skyBeside.fits ? skyBeside.setShown(!skyBeside.shown) : setSkyOpen(true)}/></Suspense>}
                brightness={brightness} data={chart} motion={motion} wheel={wheel} pulled={pulled} onPull={isPair ? undefined : pullPlanet} canPull={name => canBePulled(name, directed?.kind)} stars={stars} starContacts={starContacts} hiddenStars={hiddenStars} onHiddenStarsChange={setHiddenStars}
                comets={comets} cometChoice={cometChoice} onCometChoiceChange={setCometChoice}
                cometPassages={isPair || directed ? undefined : { instant: Date.parse(data.timestamp_utc), disabled: loading, searching, load: loadComets, onPick: goToComet, onJump: direction => goToEvent('comet', direction) }}
                mansionRings={mansionRings} mansionChoice={mansionChoice} onMansionChoiceChange={setMansionChoice}
                points={natal ? NO_POINTS : points} natalPoints={natal ? points : NO_POINTS} pointChoice={pointChoice} onPointChoiceChange={setPointChoice}
                aspects={aspects} shownAspects={shownAspects} onShownAspectsChange={setShownAspects}
                hidden={hidden} onHiddenChange={setHidden} selectedPlanet={selectedBody} onSelect={setSelectedKey}
                highlighted={highlighted} onHighlightedChange={setHighlighted}
                view={view} onViewChange={setView} zodiac={zodiac} onZodiacChange={changeZodiac}
                houseSystem={houseSystem} houseSystemShown={loading ? houseSystem : houseSystemShown} onHouseSystemChange={changeHouseSystem}
                seasons={seasons} skyNote={isPair ? '' : [shownReturn && returnNote(shownReturn.found), eclipseNote, seasonNote].filter(Boolean).join(' · ')}
                skyAction={!isPair && <>
                  {eclipse && <button type="button" onClick={() => setGlobeOpen(true)} className={ACTION_CLASS}>See it on the globe</button>}
                  {season && !shows('season') && <button type="button" onClick={besideOr('season', () => setSeasonOpen(true))} className={ACTION_CLASS}>See it in a picture</button>}
                  {sky && pointed && !skyBeside.shown && !shows('sky') && <button type="button" onClick={() => setSkyOpen(true)} className={ACTION_CLASS}>{t`See in the sky: ${pointed.map(({ name }) => t(name)).join(', ')}`}</button>}
                </>}
                timeline={!phone && timeline}/>
              {!phone && chartNotes}
            </div>)}

            <BesideColumn plain={phone} skyHeight={sky && skyBeside.shown ? skyHeight : 0} style={neutralPart(brightness)}>
              {!isPair && seasons.length > 0 && inPane('season', <SeasonOnEarth points={seasons} today={season} instant={Date.parse(data.timestamp_utc)} clock={line.clock} brightness={brightness} disabled={loading}
                place={chartPlace} shown={shows('season')} brief={skyBeside.shown || phone} onHide={hide('season')} open={seasonOpen} onOpenChange={setSeasonOpen} onPick={jumpTo}/>)}
              {weatherPlace && inPane('weather', <WeatherOfDay weather={weather} day={weatherDay(caption.local, line.clock)} instant={Date.parse(data.timestamp_utc)} dayOnly={!natal && dayOnly} place={weatherPlace} clock={line.clock} brightness={brightness}
                shown={shows('weather')} onHide={hide('weather')} open={weatherOpen} onOpenChange={setWeatherOpen} loadOld={loadOldWeather}/>)}
              {beside in about && aboutChart(beside)}
              {shows('people') && inPane('people', <PeopleBeside text={peopleText} onTextChange={setPeopleText} shown={person?.person?.id} disabled={loading} onPick={id => showFound(() => findPerson(id))} onHide={hide('people')}/>)}
              {shows('events') && inPane('events', <EventsBeside group={eventGroup} onGroupChange={setEventGroup} shown={person?.event?.id} disabled={loading} onPick={id => showFound(() => findEvent(id))} onHide={hide('events')}/>)}
              {shows('periods') && inPane('periods', <PeriodsBeside key={birthInstant} {...periodProps} onOpen={() => setPeriodsOpen(true)} onHide={hide('periods')}/>)}
              {shows('japan') && japanProps && inPane('japan', <JapaneseYearsBeside {...japanProps} onOpen={() => setJapanOpen(true)} onHide={hide('japan')}/>)}
              <Suspense fallback={null}>
                {shows('synchronies') && inPane('synchronies', <SynchroniesBeside {...synchronyProps} onOpen={() => setSynchroniesOpen(true)} onHide={hide('synchronies')}/>)}
                {shows('cycles') && inPane('cycles', <CyclesBeside {...cycleProps} onHide={hide('cycles')}/>)}
                {shows('hall') && inPane('hall', <HallBeside chart={hallChart} brightness={brightness} loadYear={loadSkyYear} loadCycle={loadChineseYears} loadPleiades={loadPleiades} onOpen={id => id ? hall.open(id) : hall.enter()} onHide={hide('hall')}/>)}
                {shows('poles') && inPane('poles', <PoleStarsBeside year={dateOf(caption.local).year} onOpen={openPoles} onHide={hide('poles')}/>)}
                {shows('jyotish') && inPane('jyotish', <JyotishBeside birth={jyotishBirth} day={jyotishDay} nakshatras={data.mansions.indian} brightness={brightness} load={loadJyotish} onOpen={jyotish.enter} onHide={hide('jyotish')}/>)}
              </Suspense>
              {sky && (phone ? shows('sky') : skyBeside.shown) && inPane('sky', <Suspense fallback={null}><RealSkyBeside {...sky} pointed={pointed} stars={stars} low={Boolean(beside) && (beside !== 'eclipse' || Boolean(eclipse))} onHeight={setSkyHeight} onPoint={pointSky} instantOfWheel={() => wheel.current?.instant} onOpen={() => setSkyOpen(true)} onHide={phone ? hide('sky') : () => skyBeside.setShown(false)}/></Suspense>)}
              {eclipse && !isPair && <EclipseOnEarth bare={phone} key={eclipse.greatest_utc} eclipse={eclipse} instant={Date.parse(data.timestamp_utc)} clock={line.clock} brightness={brightness}
                place={chartPlace} className={beside === 'eclipse' ? 'order-first' : ''}
                load={loadEclipseOnEarth} open={globeOpen} onOpenChange={setGlobeOpen}/>}
              {phone ? inPane('details', shows('details') && <BesideWindow title="Planets and aspects" onHide={hide('details')}><div className="pane-cards">{chartDetails}{chartNotes}</div></BesideWindow>) : chartDetails}
            </BesideColumn>
          </div>
        )}
        {phone && timeline && <div style={neutralPart(brightness)} className="shrink-0 relative z-10">{timeline}</div>}
        {phone && <>
          {sheet === 'sky' && eventProps && <Sheet title="Sky" brightness={brightness} onClose={closeSheet}>
            <EventBar {...eventProps} onSeason={() => { closeSheet(); if (!shows('season')) panes.put('season', 'bottom') }}>{returnChoice}</EventBar>
          </Sheet>}
          {menuFor && <PhoneMenu place={menuFor} brightness={brightness} onClose={() => setMenuFor(null)}
            views={data && Object.entries(VIEWS_OF_PHONE).map(([id, { when, ...view }]) => ({ ...PAGES.find(page => page.id === id), ...view, id, disabled: !when(canShow.current), where: shows(id) ? panes.whereIs(id) : null }))}
            onView={(id, place) => { closeSheet(); setFormOpen(false); panes.put(id, place) }}
            charts={[MODES[0], ...Object.entries(MOVING).map(([value, moving]) => ({ ...moving, value })), MODES[2]].map(({ value, label, hint }) => ({ id: value, name: label, about: hint, disabled: loading || !ready, pressed: MOVING[value] ? mode === 'transits' && moving === value : mode === value }))}
            onChart={kind => { closeSheet(); if (!MOVING[kind]) changeMode(kind); else if (mode === 'transits') changeMoving(kind); else changeMode('transits', kind) }}>
            <LanguageChoice onLeave={keepForReload} inWords/>
            {!data && <PageLinks open={pagesWithoutChart}/>}
          </PhoneMenu>}
          {!(formOpen && data) && <PhoneTabs brightness={brightness} tabs={[
            { ...tab('wheel'), label: 'Wheel', disabled: !data },
            { ...tab('sky'), label: 'Sky', disabled: !eventProps },
            { id: 'synchronies', label: 'Synchronies', golden: true, disabled: !synchronyProps, pressed: shows('synchronies'), onClick: () => { closeSheet(); besideOr('synchronies')() } },
            { id: 'menu', label: 'Menu', onClick: () => { closeSheet(); setMenuFor('bottom') } },
          ]}/>}
        </>}
        {data && !skyBeside.fits && about[aboutOpen] && aboutChart(aboutOpen, true)}
        {synchroniesOpen && synchronyProps && <Suspense fallback={null}><SynchroniesWindow {...synchronyProps} onClose={() => setSynchroniesOpen(false)}/></Suspense>}
        {periodsOpen && hasTransits && <PeriodsWindow {...periodProps} onClose={() => setPeriodsOpen(false)}/>}
        {japanOpen && japanProps && <JapaneseYearsWindow {...japanProps} onClose={() => setJapanOpen(false)}/>}
        {sky && skyOpen && <Suspense fallback={null}><RealSkyWindow {...sky} pointed={pointed} onShowChange={setSkyShow} onPick={jumpTo} onClose={() => setSkyOpen(false)}/></Suspense>}
        {jyotish.isOpen && jyotishBirth && <Suspense fallback={null}><JyotishWindow birth={jyotishBirth} day={jyotishDay} nakshatras={data.mansions.indian} brightness={brightness}
          load={loadJyotish} loadDays={(from, days) => askJyotish('jyotish/days', { days }, from)}
          onPick={instant => natal ? jumpTo(instant) : showTransits(instant)} onClose={jyotish.leave}/></Suspense>}
        {cycles.isOpen && data && !isPair && <Suspense fallback={null}><CyclesWindow {...cycleProps} onClose={cycles.leave}/></Suspense>}
        {poles.isOpen && data && !isPair && <Suspense fallback={null}><PoleStarsWindow year={dateOf(caption.local).year} egypt={polesInEgypt} brightness={brightness}
          onPick={year => jumpTo(moveTime(Date.parse(data.timestamp_utc), 'year', year - dateOf(caption.local).year, line.clock))} onClose={poles.leave}/></Suspense>}
        {hall.isOpen && <Suspense fallback={null}><AncientSkiesHall hall={hall} onLeave={keepForReload} chart={hallChart} note={loading ? 'Calculating…' : error || (isPair ? 'Choose one chart on the cosmogram first' : 'Choose a city on the cosmogram first')}
          brightness={brightness} loadYear={loadSkyYear} loadCycle={loadChineseYears} loadPleiades={loadPleiades} onPick={jumpTo}/></Suspense>}
      </div>
    </main>
  )
}

import HISTORY from '../data/history.json'
import CLIMATE from '../data/climate.json'
import { addMonths, clockOf, dateName, dateOf, isoOf, localOf, monthName, withYear, yearName } from './calendar'
import { t } from '../i18n'

// Events of history, the oldest first. `local` is the time by the clock of `offset`, Gregorian like everywhere in the
// code. `time` is "known", "about", or "unknown": then `local` is the middle of the day. An event that lasted has
// `stages`, the moments to go to: { name, local }.
export const EVENTS = [...HISTORY.map(withStages), ...CLIMATE.map(climateEvent)].sort((a, b) => localOf(a.local) - localOf(b.local))

const PEOPLE_GROUPS = { war: 'Wars', politics: 'Politics and society', space: 'Space', discovery: 'Discoveries', disaster: 'Disasters' }
const NATURE_GROUPS = { quake: 'Earthquakes and tsunamis', volcano: 'Volcanoes', storm: 'Hurricanes and tornadoes', climate: 'El Niño and La Niña', strange: 'Unusual phenomena' }

/** The kinds of events in rows: [value, label]. */
export const GROUP_ROWS = [[['', 'All'], ...Object.entries(PEOPLE_GROUPS)], [['nature', 'All of nature'], ...Object.entries(NATURE_GROUPS)]]

export const isNature = group => group === 'nature' || group in NATURE_GROUPS

export const eventsOf = group => EVENTS.filter(event => !group || event.group === group || (group === 'nature' && isNature(event.group)))

function withStages(event) {
  return event.last ? { ...event, stages: [{ name: 'Beginning', local: event.local }, { name: 'End', local: event.last }] } : event
}

// El Niño and La Niña are known by months: from the first day of the first one to the last day of the last one, with
// the middle of the strongest between them. One that still goes on has only a beginning.
function climateEvent({ phase, start, peak, end, index }) {
  const local = start + '-01T12:00'
  const years = [...new Set([start, end].filter(Boolean).map(month => month.slice(0, 4)))].join('–')
  const degrees = Math.abs(index).toFixed(1)
  const months = 'The months are those of NOAA’s Oceanic Niño Index, and the days are the first, the middle and the last of a month.'
  return {
    id: `${phase}-${start.slice(0, 4)}`, group: 'climate', time: 'unknown', local, offset: '+00:00', months: [start, end],
    title: `${phase === 'nino' ? 'El Niño' : 'La Niña'}, ${years}`,
    place: { name: 'Middle of the Pacific Ocean', country: '', latitude: 0, longitude: -145, timezone: null },
    note: [
      phase === 'nino' ? t`The water on the equator was up to ${degrees} °C warmer than usual.` : t`The water on the equator was up to ${degrees} °C colder than usual.`,
      end ? t(months) : t('It still went on in December 2026. The first month is that of NOAA’s Oceanic Niño Index, and the day is the first of the month.'),
    ].join(' '),
    source: { title: 'NOAA, Oceanic Niño Index', url: 'https://www.cpc.ncep.noaa.gov/products/analysis_monitoring/enso/oni/v6/index.php' },
    stages: end && [
      { name: 'Beginning', local },
      { name: 'Peak', local: peak + '-15T12:00' },
      { name: 'End', local: isoOf(addMonths(localOf(end + '-01T12:00'), 1) - 86400000) },
    ],
  }
}

export const eventAddress = id => '/cosmogram?' + new URLSearchParams({ event: id })

function monthOf(iso) {
  const { year, month } = dateOf(localOf(iso + '-01T12:00'))
  return withYear(t(monthName(month)), yearName(year))
}

export const eventDate = ({ local, months }) => months ? (months[1] ? months.map(monthOf).join(' – ') : t`since ${monthOf(months[0])}`) : dateName(localOf(local))

/** The moment of a stage, in ms. */
export const stageInstant = (event, { local }) => Date.parse(`${local}:00${event.offset}`)

/** "09:07", "about 04:47", or nothing when only the day is known. */
export const eventTime = ({ local, time }) => time === 'unknown' ? '' : time === 'about' ? t`about ${clockOf(localOf(local))}` : clockOf(localOf(local))

export const eventPlace = ({ place }) => [place.name, place.country].filter(Boolean).join(', ')

/** The events before and after this one; nothing at the ends of the list. */
export function neighbours({ id }) {
  const index = EVENTS.findIndex(event => event.id === id)
  return { before: EVENTS[index - 1], after: EVENTS[index + 1] }
}

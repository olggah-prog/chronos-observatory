import { language, t } from '../i18n'
import { isoOf, localOf } from './calendar'
import { EVENTS, stageInstant } from './history'
import { instantOf, localTime, midnightBefore } from './time'

// What fell together in time, in Jung's sense: the sky and the Earth on the day of the chart and within a few days of it.
// The server has the sky, the events from Wikidata and the people; the events of our own page are here.

const DAY = 86400000
const OWN = 1000 // the weight, which is about the number of articles for those of Wikidata, of an event that was chosen by hand for the page of events
const MOVEMENT = 60 // the same of the parts of something that went on for months
const LEAST_NEAR = 2 // the weight of what is told of the sky on another day

/** The local day of a moment for the server: { day: '1961-04-12', start, end, midnight }, Gregorian at all times. */
export function dayAround(local, clock) {
  const midnight = midnightBefore(local)
  return { day: isoOf(midnight).slice(0, -6), start: instantOf(midnight, clock), end: instantOf(midnight + DAY, clock), midnight }
}

const localDay = iso => localOf(iso + 'T00:00')
const heaviest = (a, b) => b.weight - a.weight
const nearest = (a, b) => Math.abs(a.away) - Math.abs(b.away) || b.weight - a.weight

/** The article about it in the language of the page, or else in English. */
export const articleAddress = id => `https://www.wikidata.org/wiki/Special:GoToLinkedPage?${new URLSearchParams({ site: [...new Set([language, 'en'])].map(code => code + 'wiki').join(','), itemid: id })}`

const sky = clock => event => {
  const instant = Date.parse(event.utc)
  return { ...event, id: [event.kind, event.utc, event.body || event.planet1 || event.name, event.planet2, event.corners, event.type].join(' '), instant, local: localTime(instant, clock) }
}

// Events of our own page, in the form of those from the server. `wikidata` in history.json has the ids of the same events there.
const OWN_EVENTS = EVENTS.flatMap(event => {
  if (!event.stages) return [{ own: event, id: event.id, title: event.title, local: localOf(event.local), instant: stageInstant(event, event), weight: OWN }]
  return event.stages.map(stage => ({
    own: event, id: `${event.id} ${stage.name}`, title: event.title, stage: stage.name, local: localOf(stage.local), instant: stageInstant(event, stage), weight: event.months ? MOVEMENT : OWN,
  }))
})
const sameDays = new Map() // of an event of Wikidata, the days on which our page has it
for (const { own, local } of OWN_EVENTS) for (const id of own.wikidata || []) sameDays.set(id, [...(sameDays.get(id) || []), midnightBefore(local)])

// What the day is about, where the name says only what it was.
const HAPPENED = { discovery: t('Discovery@event'), art: t('First appears@event'), building: t('Opening@event'), space: t('Launch@event') }

const fromServer = event => ({
  id: event.id, article: event.id, title: event.title, group: event.group, weight: event.weight, local: localDay(event.at),
  stage: event.last && event.last !== '-' ? (event.ends ? 'End' : 'Beginning') : HAPPENED[event.group],
})
// The day of the source and that of our page can be one apart, by the clock of the place.
const isDouble = event => (sameDays.get(event.article) || []).some(day => Math.abs(event.local - day) <= DAY)

/**
 * The list for the day that begins at `today`, a local time, from the answer of the server: { day, near }, each { sky, earth }, and in `day` also { born, died }.
 * Every row has a `weight`, and `away`, in days, where it was on another day.
 */
export function gather(answer, clock) {
  const { today, earth } = answer
  const withDistance = event => ({ ...event, away: Math.round((midnightBefore(event.local) - today) / DAY) })
  const heaven = answer.sky.map(sky(clock)).map(withDistance)
  const own = OWN_EVENTS.map(withDistance)
  const [day, near] = [earth.day, earth.near].map(list => list.map(fromServer).filter(event => !isDouble(event)).map(withDistance))
  const people = list => list.map(person => withDistance({ ...person, local: localDay(person.at) }))

  return {
    day: {
      sky: heaven.filter(({ away }) => !away).sort(heaviest),
      earth: [...own.filter(({ away }) => !away), ...day].sort(heaviest),
      born: people(answer.born), died: people(answer.died),
    },
    near: {
      sky: heaven.filter(({ away, weight, kind }) => away && (weight >= LEAST_NEAR || kind === 'station')).sort((a, b) => heaviest(a, b) || nearest(a, b)),
      earth: [...own.filter(({ away }) => away && Math.abs(away) <= earth.within), ...near].sort(heaviest),
    },
  }
}

/** "the day before", "3 days before": how far another day is from that of the chart. */
export function awayName(away) {
  const days = Math.abs(away)
  if (days === 1) return t(away < 0 ? 'the day before' : 'the day after')
  return away < 0 ? t`${days} days before` : t`${days} days after`
}

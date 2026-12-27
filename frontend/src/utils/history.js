import EVENTS from '../data/history.json'
import { clockOf, dateName, localOf } from './calendar'
import { t } from '../i18n'

// Events of history, the oldest first. `local` is the time by the clock of `offset`, Gregorian like everywhere in the
// code. `time` is "known", "about", or "unknown": then `local` is the middle of the day.
export { EVENTS }

export const GROUPS = { war: 'Wars', politics: 'Politics and society', space: 'Space', discovery: 'Discoveries', disaster: 'Disasters' }

export const eventAddress = id => '/cosmogram?' + new URLSearchParams({ event: id })

export const eventDate = ({ local }) => dateName(localOf(local))

/** "09:07", "about 04:47", or nothing when only the day is known. */
export const eventTime = ({ local, time }) => time === 'unknown' ? '' : time === 'about' ? t`about ${clockOf(localOf(local))}` : clockOf(localOf(local))

export const eventPlace = ({ place }) => [place.name, place.country].filter(Boolean).join(', ')

/** The events before and after this one; nothing at the ends of the list. */
export function neighbours({ id }) {
  const index = EVENTS.findIndex(event => event.id === id)
  return { before: EVENTS[index - 1], after: EVENTS[index + 1] }
}

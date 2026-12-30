// The instruments of the hall of ancient skies, from the oldest to the youngest.

import { t } from '../i18n'
import { clockOf, dateName, dateOf, yearName } from './calendar'
import { inRange } from './time'

const DAY = 86400000

/**
 * `needs` is what of the chart must be known, `lasts` how much time goes by in the small picture, and `shows` whether
 * the clock or the date is written under it then. `short` is the name where there is little room. `isThin` is a picture of thin lines alone. `tall` is the height of the picture as a part of its width.
 */
export const INSTRUMENTS = [
  {
    id: 'egyptian-night', name: 'Egyptian Night', from: 'Egypt · star tables of 2100 BC', needs: ['place', 'time'], lasts: DAY, shows: 'time', isThin: true, tall: 246 / 380,
    text: 'The goddess Nut is the sky. She swallows the Sun in the evening, and 36 rising stars, the decans, tell the hours.',
  },
  {
    id: 'babylonian-sky', name: 'Babylonian Sky', from: 'Babylonia · clay tablets of 1000 BC', needs: [], lasts: 27.3 * DAY, shows: 'date', tall: 1,
    text: 'The sky before there were twelve signs: three roads of the gods, and the constellations that the Moon visits.',
  },
  {
    id: 'pleiades-year', name: 'Year of the Pleiades', from: 'Many peoples · Hesiod, about 700 BC', needs: ['place'], lasts: 365 * DAY, shows: 'date', isEven: true, tall: 1,
    text: 'Seven small stars that told when to reap, to plough and to begin the year, from Greece to New Zealand.',
  },
  {
    id: 'year-animals', name: 'Year Animals', from: 'China · counted since the 1st century', needs: [], lasts: 12 * 365.25 * DAY, shows: 'year', isThin: true, tall: 1,
    text: 'Twelve animals and five elements give every year its name. The same name comes back after sixty years.',
  },
  {
    id: 'chinese-sky', name: 'Chinese Sky', from: 'China · constellations of the 3rd century', needs: ['place', 'mansions'], lasts: 90 * DAY, shows: 'date', tall: 1,
    text: 'The whole sky around the pole, in small constellations of its own, with the 28 mansions of the Moon on the rim.',
  },
  {
    id: 'maya-calendar', name: 'Maya Calendar', from: 'Maya cities · 3rd to 9th century', needs: [], lasts: 8 * DAY, shows: 'date', isEven: true, isThin: true, tall: 328 / 478,
    text: 'Wheels of 13, 20 and 365 days turn together like cogs. The same day comes back after 52 years.',
  },
  {
    id: 'prague-astrolabe', name: 'Prague Astrolabe', from: 'Prague · town hall clock of 1410', needs: ['place', 'time'], lasts: DAY, shows: 'time', tall: 1,
    text: 'The Sun, the Moon and the zodiac go around one dial, which tells four kinds of time at once.',
  },
  {
    id: 'gdansk-clock', name: 'Christian Astronomical Calendar in Gdansk', short: 'Christian Calendar', from: 'Gdansk · church clock of 1470', needs: [], lasts: 365 * DAY, shows: 'date', tall: 1,
    text: 'A calendar as a disc. Every day of the year has its row, with its saint and the new moons of 76 years.',
  },
]

const WORDS = { place: 'the place', time: 'the hour', mansions: 'the lunar mansions' }

/** What the chart lacks for an instrument, in words, or null. */
export function lacking({ needs }, chart) {
  const missing = needs.filter(need => !chart[need])
  const [first, second] = missing.map(need => WORDS[need])
  return second ? t`${first} and ${second}` : first || null
}

/** The moment that the small picture of an instrument has come to, when `part` of its run has passed. */
export function momentOf({ isEven, lasts }, start, part) {
  const there = start + (isEven ? part : part * part * (3 - 2 * part)) * lasts
  return inRange(there) ? there : start
}

const WRITTEN = { time: clockOf, date: dateName, year: local => yearName(dateOf(local).year) }

/** What is written under the picture while it moves. */
export const writtenFor = ({ shows }, local) => WRITTEN[shows](local)

/** Whether the person has asked the computer for less movement. */
export const stillWanted = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

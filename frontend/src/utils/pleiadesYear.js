// The year of the Pleiades: on which days people see them come back, stand highest at midnight, set at dawn and go.
// The server gives these days for every 400th year, see pleiades.py.

import { dayName } from './calendar'

export const YEAR_DAYS = 365.2425

/** The four days in the order of a year of the stars. `name` stands on the dial and `hint` says what it is. */
export const TURNS = [
  { key: 'rising', name: 'Seen again at dawn', hint: 'The first morning when they can be seen before sunrise, after the weeks when the Sun hides them' },
  { key: 'midnight', name: 'Highest at midnight', hint: 'They stand opposite the Sun and shine all night' },
  { key: 'setting', name: 'Set at dawn', hint: 'The first morning when they are seen going down in the west before sunrise' },
  { key: 'last', name: 'Last seen at dusk', hint: 'The last evening when they can be seen after sunset' },
]

/** The four days that the Irish year began its quarters with, as days since 1 January. */
export const IRISH_DAYS = [
  { name: 'Imbolc', month: 2, day: 31 }, { name: 'Beltane', month: 5, day: 120 }, { name: 'Lughnasadh', month: 8, day: 212 }, { name: 'Samhain', month: 11, day: 304 },
]

/** `uses` are the days that a people kept, and `year` and the place are those of its source. */
export const PEOPLES = [
  {
    id: 'babylon', name: 'Babylonians', year: -999, latitude: 32.54, longitude: 44.42, where: 'Babylon', uses: ['rising'],
    text: 'The tablets of MUL.APIN expect them back on the first day of the second month. If they came only a month later, the year got a thirteenth month.',
    sources: [['MUL.APIN I ii 38, Gap A 8–11', 'https://iris.uniroma1.it/retrieve/e3835315-f519-15e8-e053-a505fe0a3de9/Verderame_Pleiades_2016.pdf']],
  },
  {
    id: 'greeks', name: 'Greeks', year: -699, latitude: 38.33, longitude: 23.1, where: 'Boeotia', uses: ['last', 'rising', 'setting'],
    text: 'Hesiod tells the farmer: they are hidden for forty nights; when they come back, begin the harvest, and when they set, plough.',
    sources: [['Works and Days 383–387, 614–617', 'https://cts.perseids.org/read/greekLit/tlg0020/tlg002/perseus-eng2/365-455']],
  },
  {
    id: 'celts', name: 'Celts', year: 500, latitude: 53.58, longitude: -6.61, where: 'Ireland', uses: ['midnight'], irish: true,
    text: 'About 500 AD they stood highest at midnight on the eve of Samhain, the beginning of winter, to which Halloween goes back. We know of no old Irish text that links the two. It is a guess of later writers, such as R. H. Allen in 1899.',
    sources: [['Tochmarc Emire', 'https://celt.ucc.ie/published/T301021.html'], ['Allen, Star Names', 'https://penelope.uchicago.edu/Thayer/E/Gazetteer/Topics/astronomy/_Texts/secondary/ALLSTA/Taurus*.html']],
  },
  {
    id: 'aztecs', name: 'Aztecs', year: 1507, latitude: 19.43, longitude: -99.13, where: 'Tenochtitlan', uses: ['midnight'],
    text: 'Here they do pass almost overhead. Once in 52 years all fires were put out, and people waited for the Pleiades to cross the middle of the sky at midnight. Then the world would go on, and a new fire was lit. The last time was in 1507.',
    sources: [['Sahagún, Florentine Codex 4 and 7', 'https://www.redalyc.org/journal/4238/423872655010/movil']],
  },
  {
    id: 'andes', name: 'Andes', year: 1608, latitude: -12.14, longitude: -76.23, where: 'Huarochirí', uses: ['rising'],
    text: 'If they look large when they come back, the year will be good; if small, hungry. So says a Quechua book of about 1608, and farmers still watch them in June. A study of 2000 found a reason: before dry El Niño years, thin high clouds dim them.',
    sources: [['Huarochirí Manuscript 29', 'https://www.redalyc.org/journal/1050/105075408006/105075408006.pdf'], ['Orlove, Chiang, Cane 2000', 'https://ideas.repec.org/a/nat/nature/v403y2000i6765d10.1038_47456.html']],
  },
  {
    id: 'maori', name: 'Māori', year: 2022, latitude: -41.29, longitude: 174.78, where: 'New Zealand', uses: ['rising'],
    text: 'Here they are Matariki. They come back in the middle of winter, and the new year begins at the next waning Moon. Some tribes wait for Rigel instead. Since 2022 it is a public holiday.',
    sources: [['Matariki dates', 'https://www.mbie.govt.nz/assets/matariki-dates-2022-to-2052-matariki-advisory-group.pdf'], ['Matariki', 'https://en.wikipedia.org/wiki/Matariki']],
  },
]

/** What the server is asked with; it needs no more than this. */
export const placeKey = ({ latitude, longitude }) => `${latitude.toFixed(2)},${longitude.toFixed(2)}`

/** The four days of any year, as days since 1 January, and the height at midnight in degrees. What is not known is null. */
export function daysOfYear(years, year) {
  let i = years.findIndex((next, at) => at > 0 && next.year >= year)
  if (i < 0) i = years.length - 1 // a little after the last one it goes on in the same way
  const [before, after] = [years[i - 1], years[i]]
  const part = (year - before.year) / (after.year - before.year)
  const between = key => before[key] === null || after[key] === null ? null : before[key] + (after[key] - before[key]) * part
  const days = Object.fromEntries(['rising', 'midnight', 'setting', 'last', 'height'].map(key => [key, between(key)]))
  return { ...days, hidden: days.rising === null ? null : Math.round(days.rising - days.last) }
}

/** "31 Oct", in the calendar of today. */
export function nameOfDay(days) {
  const date = new Date(Date.UTC(2001, 0, 1 + Math.floor((days % 365 + 365) % 365)))
  return dayName(date.getUTCMonth() + 1, date.getUTCDate())
}

/** How much of the year has passed at a local time, in days of that calendar. */
export function dayOfYear(local) {
  const start = new Date(local)
  start.setUTCMonth(0, 1)
  start.setUTCHours(0, 0, 0, 0)
  return (local - start) / 86400000
}

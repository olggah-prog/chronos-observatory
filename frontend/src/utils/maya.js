// The calendar of the Maya. A day is counted from the beginning of the Long Count, 13.0.0.0.0 4 Ajaw 8 Kumk'u, which is
// the day 584283 of the Julian day number (the GMT correlation), 11 August 3114 BC in the Gregorian calendar.
// The radiocarbon dates of a lintel from Tikal support it (Kennett et al., Scientific Reports 3, 1597, 2013),
// and the day keepers in the highlands of Guatemala still count the sacred days by it.

import { t } from '../i18n'

const DAY = 86400000
const CORRELATION = 584283
const UNIX_DAY = 2440588 // Julian day number of 1 January 1970
export const SACRED = 260
export const HAAB = 365
export const ROUND = 18980 // days until a sacred day meets the same day of the year again: 73 × 260, 52 × 365

const modulo = (value, by) => ((value % by) + by) % by

/** The day of a local time. The Maya day is taken from midnight to midnight; when the Maya began it is not known for certain. */
export const mayaDay = local => Math.floor(local / DAY) + UNIX_DAY - CORRELATION
/** The local midnight at which a day begins. */
export const midnightOfDay = day => (day + CORRELATION - UNIX_DAY) * DAY

// `sense` is the plain meaning of the name in the highlands, `born` what is said there of who was born on the day. Both are
// from "The Meaning of the Days in the Maya Sacred Calendar" by the K'iche' day keepers Komon Tohil of Zunil,
// Guatemala, at the National Museum of the American Indian (maya.nmai.si.edu), in short.
export const DAY_SIGNS = [
  { name: 'Imix', kiche: 'Imox', sense: 'the water of seas and lakes', born: 'hard-working, intuitive, creative' },
  { name: "Ik'", kiche: "Iq'", sense: 'wind, air and spirit', born: 'emotional, sociable, considerate' },
  { name: "Ak'bal", kiche: "Aq'ab'al", sense: 'darkness and dawn', born: 'humble, serious, precise' },
  { name: "K'an", kiche: "K'at", sense: 'a net', born: 'makers of laws, drawn to fire' },
  { name: 'Chikchan', kiche: 'Kan', sense: 'the feathered serpent', born: 'wise and sincere' },
  { name: 'Kimi', kiche: 'Kame', sense: 'death, and the owl that announces it', born: 'strong, with much to bear' },
  { name: "Manik'", kiche: 'Kej', sense: 'the deer', born: 'defenders of others, strong, easily angered' },
  { name: 'Lamat', kiche: "Q'anil", sense: 'seed, and the colour yellow', born: 'in need of the support of others' },
  { name: 'Muluk', kiche: 'Toj', sense: 'an offering, a payment', born: 'peacemakers who teach themselves' },
  { name: 'Ok', kiche: "Tz'i'", sense: 'the dog', born: 'intelligent and jealous' },
  { name: 'Chuwen', kiche: "B'atz'", sense: 'thread', born: 'successful, respected, teachers' },
  { name: 'Eb', kiche: 'E', sense: 'the road', born: 'sociable, generous, travellers' },
  { name: 'Ben', kiche: 'Aj', sense: 'cane, and the maize field', born: 'lucky, calm, intelligent' },
  { name: 'Ix', kiche: "I'x", sense: 'the jaguar', born: 'strong and vigorous' },
  { name: 'Men', kiche: "Tz'ikin", sense: 'the bird', born: 'good, kind, romantic' },
  { name: 'Kib', kiche: 'Ajmaq', sense: 'will', born: 'brave and temperamental' },
  { name: 'Kaban', kiche: "No'j", sense: 'wisdom and reason', born: 'prudent, merchants or doctors' },
  { name: "Etz'nab", kiche: 'Tijax', sense: 'the obsidian knife', born: 'brave healers, easily angered' },
  { name: 'Kawak', kiche: 'Kawoq', sense: 'thunder', born: 'judges, and people who foretell the future' },
  { name: 'Ajaw', kiche: "Ajpu'", sense: 'the lord Sun', born: 'talented, affectionate, hot-tempered' },
]

export const HAAB_MONTHS = ['Pop', 'Wo', 'Sip', "Sotz'", 'Sek', 'Xul', "Yaxk'in", 'Mol', "Ch'en", 'Yax', 'Sak', 'Keh', 'Mak', "K'ank'in", 'Muwan', 'Pax', "K'ayab", "Kumk'u", 'Wayeb']

/** The local midnight of a Julian day number. */
export const dateOfJulianDay = day => (day - UNIX_DAY) * DAY
/** The Julian day number of a local time. */
export const julianDayOf = local => Math.floor(local / DAY) + UNIX_DAY

/** The number from 1 to 13 and the sign from 0 to 19 of a day. */
export const sacredDay = day => ({ number: modulo(day + 3, 13) + 1, sign: modulo(day - 1, 20) })
/** Its place in the 260 days, from 0 for 1 Imix. */
export const sacredPlace = day => modulo(day + 159, SACRED)
/** The day of the year: { place (0 to 364), number (0 to 19), month (0 to 18) }. Day 0 is that on which the month is seated. */
export function haabDay(day) {
  const place = modulo(day + 348, HAAB)
  return { place, number: place % 20, month: Math.floor(place / 20) }
}

export const sacredName = day => `${sacredDay(day).number} ${t(DAY_SIGNS[sacredDay(day).sign].name)}`
export const haabName = day => `${haabDay(day).number} ${t(HAAB_MONTHS[haabDay(day).month])}`

// The parts of the Long Count, the largest first: how many days each has, and how many of it make one of the next.
export const PERIODS = [
  { name: "B'ak'tun", days: 144000, count: 20, text: '144,000 days, about 394 years' },
  { name: "K'atun", days: 7200, count: 20, text: '7,200 days, about 20 years' },
  { name: 'Tun', days: 360, count: 20, text: '360 days' },
  { name: 'Winal', days: 20, count: 18, text: '20 days' },
  { name: "K'in", days: 1, count: 20, text: 'one day' },
]
const ERA = 13 * 144000

/** The five numbers of the Long Count. Before its beginning the 13 b'ak'tuns of the world before are counted. */
export function longCount(day) {
  let rest = day <= 0 ? day + ERA : day
  return PERIODS.map(({ days }) => {
    const number = Math.floor(rest / days)
    rest -= number * days
    return number
  })
}

export const countName = day => longCount(day).join('.')

/** How far the wheels are on the way to the next day, when `part` of its time has passed: they rest on each day for a while. */
export function eased(part) {
  const moving = Math.max(0, (Math.abs(part) - 0.45) / 0.55)
  return Math.sign(part) * moving * moving * (3 - 2 * moving)
}

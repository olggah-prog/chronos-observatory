// The calendar disc of the astronomical clock in St Mary's Church in Gdansk (Hans Düringer, 1464–1470): what its rings hold.
// The rings and the reckoning of the new moons are from L. Gislén and W. Orchiston, "Analysis of the New Moon Times on the
// Calendar Disk of the Astronomical Clock in Gdansk, Poland", Journal of Astronomical History and Heritage 25 (2022), 75–82.

import { eclipticLongitude } from './astrolabe'
import { t } from '../i18n'
import { dateOf, dayName, isJulian, isRealDate, midnightOf } from './calendar'
import { between, dayOf, norm } from './skyYear'

const [MINUTE, HOUR, DAY] = [60000, 3600000, 86400000]
const LENGTHS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
export const SLOTS = 365 // the disc has no place for 29 February
export const CYCLE = 19 // years after which the new moons come back to the same days
export const DISC_YEARS = 4 * CYCLE
const FIRST_YEAR = 1463 // of the disc that is in the church; it was to be written anew every 76 years

/** The days of the disc: { month (1 to 12), day }. */
export const DAYS = LENGTHS.flatMap((length, i) => Array.from({ length }, (_, day) => ({ month: i + 1, day: day + 1 })))
const STARTS = LENGTHS.map((_, i) => LENGTHS.slice(0, i).reduce((sum, length) => sum + length, 0))
export const slotOf = ({ month, day }) => STARTS[month - 1] + Math.min(day, LENGTHS[month - 1]) - 1

/** Where the pointer is, in slots from the beginning of the year. The disc needs both 28 and 29 February for one slot. */
export function positionAt(local) {
  const date = dateOf(local)
  const passed = local / DAY - Math.floor(local / DAY)
  const isLong = date.month === 2 && date.day > 27 && isRealDate(date.year, 2, 29)
  return slotOf(date) + (isLong ? (passed + date.day - 28) / 2 : passed)
}

const ROMAN = [[50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']]
export function roman(number) {
  let text = ''
  for (const [value, letter] of ROMAN) while (number >= value) { text += letter; number -= value }
  return text
}

const LATIN_MONTHS = ['Ian.', 'Feb.', 'Mart.', 'Apr.', 'Mai.', 'Iun.', 'Iul.', 'Aug.', 'Sept.', 'Oct.', 'Nov.', 'Dec.']
const nonesOf = month => [3, 5, 7, 10].includes(month) ? 7 : 5

/** The Roman name of a day: { mark, text, days, of, month }; `mark` is K, N or I on the Kalends, Nones and Ides, `days` are left until `of` in `month`. */
export function romanDate({ month, day }) {
  const nones = nonesOf(month)
  const [name, letter, days, of] = day === 1 ? ['Kal.', 'K', 0, month]
    : day <= nones ? ['Non.', 'N', nones - day, month]
      : day <= nones + 8 ? ['Id.', 'I', nones + 8 - day, month]
        : ['Kal.', 'K', LENGTHS[month - 1] + 1 - day, month % 12 + 1]
  const count = days === 0 ? '' : days === 1 ? 'prid. ' : `${roman(days + 1)} `
  return { mark: days ? null : letter, text: `${count}${name} ${LATIN_MONTHS[of - 1]}`, days, of: { K: 'Kalends', N: 'Nones', I: 'Ides' }[letter], month: dayName(of, letter === 'K' ? 1 : letter === 'N' ? nones : nones + 8) }
}

// Cisiojanus, the verse by which the feasts were learnt, with a syllable for every day; two lines for a month. The second line of January
// is as on the disc; for the other months the common wording is taken (Grotefend).
const VERSES = `ci-si-o ja-nus e-pi si-bi ven-di-cat oc fe-li mar an / pris-ca fab ag vin-cen tum pau-lus no-bi-le lu-men
bri pur bla-sus ag dor fe-bru ap sco-las-ti-ca va-lent / ju-li con-jun-ge tunc pe-trum mat-thi-am in-de
mar-ti-us a-dri-a per de-co-ra-tur gre-go-ri-o cyr / ger-trud al-ba be-ne junc-ta ma-ri-a ge-ne-tri-ce
a-pril in am-bro-si-i fes-tis o-vat at-que ti-bur-ti / et va-ler sanc-ti-que ge-or mar-ci-que vi-ta-lis
phi-lip crux flor got jo-han la-tin e-pi ne ser et soph / ma-jus in hac se-ri-e te-net ur-ban in pe-de cris can
nic mar-cel-le bo-ni dat jun pri-mi ba cy-ri-ni / vi-ti-que mar pro-thas al sanc-ti jo-han jo dor le pe pau
jul pro-ces u-dal oc wil ki-li fra be-ne mar-gar a-post al / ar-nol-fus prax mag ap christ ja-co-bi-que sim ab-don
pe steph steph pro-tho six don cyr ro lau ti-bur hip eus / sump-ti-o a-ga-pi-ti ti-mo bar-tho-lo ruf aug coll auc-ti
e-gi-di-um sep ha-bet nat gor-gon pro-ti-que crux nic / eu lam-per-ti-que mat mau-ri-ci-us et da wen mich jer
re-mi-que fran-cis-cus mar-cus di ger ar-te-que ca-lix / gal-le lu-cas vel und se se-ve cris-pi-ne si-mo-nis quin
om-ne no-vem-bre le-o qua the-o mar-tin bric-ci-i-que / post haec e-li-sa ce cle crys ka-tha-ri-na sat an
de-cem-ber bar-ba ni-co con-cep et al-ma lu-ci-a / sanc-tus ab in-de tho-mas mo-do nat steph jo pu tho-mae sil`

// For every day { text, word, line }: its syllable, the number of its word in the line, and the words of the line.
export const SYLLABLES = VERSES.split(/\n| \/ /).flatMap(line => {
  const words = line.trim().split(' ')
  return words.flatMap((word, i) => word.split('-').map(text => ({ text, word: i, line: words.map(part => part.replaceAll('-', '')) })))
})

// The feasts that the verse stands for. Those written on the disc itself are more, and are not published day by day.
const FEASTS = [
  '1 Circumcision of Christ, 6 Epiphany, 13 Octave of Epiphany, 14 Felix, 16 Marcellus, 17 Anthony, 18 Prisca, 20 Fabian and Sebastian, 21 Agnes, 22 Vincent, 25 Conversion of Paul',
  '1 Bridget, 2 Purification of Mary, 3 Blaise, 5 Agatha, 6 Dorothy, 9 Apollonia, 10 Scholastica, 14 Valentine, 16 Juliana, 22 Chair of Peter, 24 Matthias',
  '4 Adrian, 7 Perpetua, 12 Gregory, 16 Cyriacus, 17 Gertrude, 21 Benedict, 25 Annunciation to Mary',
  '4 Ambrose, 14 Tiburtius and Valerian, 23 George, 25 Mark, 28 Vitalis',
  '1 Philip and James, 3 Finding of the Cross, 4 Florian, 5 Gotthard, 6 John at the Latin Gate, 10 Gordian and Epimachus, 12 Nereus and Achilleus, 13 Servatius, 15 Sophia, 25 Urban, 31 Cantius and Cantianus',
  '1 Nicomedes, 2 Marcellinus and Peter, 5 Boniface, 9 Primus and Felician, 11 Barnabas, 12 Cyrinus, 15 Vitus, 18 Mark and Marcellian, 19 Gervase and Protase, 21 Alban, 24 Birth of John the Baptist, 26 John and Paul, 27 Seven Sleepers, 28 Leo, 29 Peter and Paul, 30 Commemoration of Paul',
  '2 Processus and Martinian, 4 Ulrich, 6 Octave of Peter and Paul, 7 Willibald, 8 Kilian, 10 Seven Brothers, 11 Translation of Benedict, 13 Margaret, 15 Parting of the Apostles, 17 Alexius, 18 Arnulf, 21 Praxedes, 22 Mary Magdalene, 23 Apollinaris, 24 Christina, 25 James, 29 Simplicius, 30 Abdon and Sennen',
  '1 Peter in Chains, 2 Pope Stephen, 3 Finding of Stephen, 6 Sixtus, 7 Donatus, 8 Cyriacus, 9 Romanus, 10 Lawrence, 11 Tiburtius, 13 Hippolytus, 14 Eusebius, 15 Assumption of Mary, 18 Agapitus, 22 Timothy, 24 Bartholomew, 27 Rufus, 28 Augustine, 29 Beheading of John, 30 Felix and Adauctus',
  '1 Giles, 8 Birth of Mary, 9 Gorgonius, 11 Protus and Hyacinth, 14 Exaltation of the Cross, 15 Nicomedes, 16 Euphemia, 17 Lambert, 21 Matthew, 22 Maurice, 27 Cosmas and Damian, 28 Wenceslas, 29 Michael, 30 Jerome',
  '1 Remigius, 4 Francis, 7 Pope Mark, 9 Denis, 10 Gereon, 14 Callixtus, 16 Gall, 18 Luke, 21 Eleven Thousand Virgins, 23 Severin, 25 Crispin and Crispinian, 28 Simon and Jude, 31 Quentin',
  '1 All Saints, 6 Leonard, 8 Four Crowned Martyrs, 9 Theodore, 11 Martin, 13 Brice, 19 Elizabeth, 22 Cecilia, 23 Clement, 24 Chrysogonus, 25 Catherine, 29 Saturninus, 30 Andrew',
  '4 Barbara, 6 Nicholas, 8 Conception of Mary, 13 Lucy, 21 Thomas, 25 Christmas, 26 Stephen, 27 John, 28 Holy Innocents, 29 Thomas Becket, 31 Sylvester',
]
/** The feast of every day of the disc, or null. */
export const FEAST_OF = Array(SLOTS).fill(null)
FEASTS.forEach((list, i) => t(list).split(', ').forEach(entry => {
  const [, day, name] = entry.match(/^(\d+) (.+)$/)
  FEAST_OF[slotOf({ month: i + 1, day: Number(day) })] = name
}))

const LETTERS = 'ABCDEFG'
export const letterOf = slot => LETTERS[slot % 7]

/** The letter that Sundays have at a date. It changes after 29 February, and did in October 1582. */
export function sundayLetter(local) {
  const day = Math.floor(local / DAY)
  const weekday = (((day + 4) % 7) + 7) % 7
  const date = dateOf(local)
  const slot = slotOf(date) + (date.month === 2 && date.day === 29 ? 1 : 0)
  return LETTERS[(((slot - weekday) % 7) + 7) % 7]
}

const modulo = (value, by) => ((value % by) + by) % by

function easterOf(year) {
  if (year < 326) return null // before the Council of Nicaea there was no common rule
  const moon = year % 19
  if (isJulian(midnightOf(year, 4, 1))) {
    const full = (19 * moon + 15) % 30
    const sum = full + (2 * (year % 4) + 4 * (year % 7) - full + 34) % 7 + 114
    return { month: Math.floor(sum / 31), day: sum % 31 + 1 }
  }
  const century = Math.floor(year / 100)
  const h = (19 * moon + century - Math.floor(century / 4) - Math.floor((8 * century + 13) / 25) + 15) % 30
  const full = h - Math.floor(h / 28) * (1 - Math.floor(29 / (h + 1)) * Math.floor((21 - moon) / 11))
  const sunday = full - (year + Math.floor(year / 4) + full + 2 - century + Math.floor(century / 4)) % 7
  const month = 3 + Math.floor((sunday + 40) / 44)
  return { month, day: sunday + 28 - 31 * Math.floor(month / 4) }
}

/** What the small disc in the middle has for a year; `letters` are one, or two when they change. */
export function yearNumbers(year) {
  return {
    year, golden: modulo(year, 19) + 1, solar: modulo(year + 8, 28) + 1, indiction: modulo(year + 2, 15) + 1, easter: easterOf(year),
    letters: [...new Set(LENGTHS.map((_, i) => sundayLetter(midnightOf(year, i + 1, 1))))].join(''),
  }
}

/** The first of the 76 years on the disc that has this year. */
export const discStart = year => FIRST_YEAR + DISC_YEARS * Math.floor((year - FIRST_YEAR) / DISC_YEARS)

// The new moons of the disc go on evenly, with the month of the Alfonsine tables (29;31,50,7,37,27,8,25 days) from
// 19 January 1463, 10;27.36 hours after noon in Toledo, and 1;16 hours later on the clock of the disc.
const MONTH = [29, 31, 50, 7, 37, 27, 8, 25].reduceRight((sum, digit) => sum / 60 + digit, 0) * DAY
const FIRST_NEW_MOON = midnightOf(FIRST_YEAR, 1, 19) + (12 + 10 + 27.3615 / 60 + 76 / 60) * HOUR
const DISC_AHEAD = 60 * MINUTE // of Greenwich: 1;16 hours from Toledo, which is 4° to the west

/** The new moons that stand on the disc from `start` on: { slot, cycle (0 to 3), golden, hours, minutes, instant }, hours counted from noon. */
export function discNewMoons(start) {
  const [from, to] = [start, start + DISC_YEARS].map(year => midnightOf(year, 1, 1) + DAY / 2)
  const list = []
  for (let count = Math.ceil((from - FIRST_NEW_MOON) / MONTH); ; count++) {
    const local = Math.round((FIRST_NEW_MOON + count * MONTH) / MINUTE) * MINUTE
    if (local >= to) return list
    const noon = Math.floor((local - DAY / 2) / DAY) * DAY + DAY / 2
    const date = dateOf(noon)
    list.push({
      slot: slotOf(date), cycle: Math.floor((date.year - start) / CYCLE), golden: modulo(date.year, 19) + 1,
      hours: Math.floor((local - noon) / HOUR), minutes: Math.round((local - noon) % HOUR / MINUTE), noon, instant: local - DISC_AHEAD,
    })
  }
}

export const nearestNewMoon = (moons, instant) => moons.reduce((best, moon) => Math.abs(moon.instant - instant) < Math.abs(best.instant - instant) ? moon : best)

const longitudeOf = (year, name, instant) => eclipticLongitude(between(year.places[name], dayOf(year, instant)), year.obliquity)
export const sunLongitude = (year, instant) => longitudeOf(year, 'Sun', instant)
export const elongationAt = (year, instant) => norm(longitudeOf(year, 'Moon', instant) - sunLongitude(year, instant))

/** The true new moon next to an instant, or null when it is not in the loaded year. */
export function trueNewMoon(year, near) {
  let instant = near
  for (let i = 0; i < 12; i++) {
    const day = dayOf(year, instant)
    if (day < 0 || day > year.places.Sun.length - 1) return null
    instant -= (norm(elongationAt(year, instant) + 180) - 180) / 12.19 * DAY
  }
  return instant
}

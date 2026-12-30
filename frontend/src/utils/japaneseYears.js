// The heavy years of Japan. Two ways of counting them, which have nothing to do with each other:
// yakudoshi, the dangerous ages, and daisakkai, three years of every twelve in the Six-Star Astrology of Kazuko Hosoki.
// Sources: ARCHITECTURE.md, "Japanese years".

const DAY = 86400000
const mod = (value, by) => ((value % by) + by) % by
const KEY = 'chronos.japaneseYears.sex'

export const ROUND = 12 // years

/** By the old count a child is one year old at birth, and everybody gets a year older at the New Year. */
export const ageIn = (year, birthYear) => year - birthYear + 1

export const DANGEROUS_AGES = { female: [19, 33, 37, 61], male: [25, 42, 61] }
export const GREAT_AGE = { female: 33, male: 42 }

/** 'main', 'before' or 'after' a dangerous age, or null: { part, age } where `age` is the dangerous one. */
export function yakudoshiAt(age, sex) {
  const ages = DANGEROUS_AGES[sex]
  for (const [part, shift] of [['main', 0], ['before', 1], ['after', -1]]) {
    if (ages.includes(age + shift)) return { part, age: age + shift }
  }
  return null
}

const STARS = ['Saturn', 'Venus', 'Mars', 'Uranus', 'Jupiter', 'Mercury']
// The seasons of the twelve years, in their order.
export const PHASES = ['seed', 'growth', 'flower', 'weakness', 'achievement', 'disorder', 'reunion', 'wealth', 'stability', 'shadow', 'halt', 'decline']
const HALT = PHASES.indexOf('halt')

/**
 * The star of a birth: { star, isPlus, haltYear, isOwnYear }. The day in the count of sixty days gives the star, ten days to each, and the year gives plus or minus.
 * `haltYear` is the place among the twelve animals, from the Rat, of the middle year of daisakkai. Whoever is born in such a year is called reigo.
 * `local` is the local time of the birth and `year` its year. The year begins on 1 January, as in Hosoki's tables.
 */
export function starOf(local, year) {
  const day = mod(Math.floor(local / DAY) + 17, 60) // 1 January 1970 was the 18th day, xin-si
  const star = Math.floor(day / 10)
  const animal = mod(year - 4, 12)
  const isPlus = animal % 2 === 0
  const haltYear = mod(10 - 2 * star, 12) + (isPlus ? 0 : 1)
  return { number: day + 1, star: STARS[star], isPlus, haltYear, isOwnYear: animal === haltYear }
}

export const phaseIn = (year, { haltYear }) => PHASES[mod(year - 4 - haltYear + HALT, 12)]
export const DAISAKKAI = ['shadow', 'halt', 'decline']

export function loadSex() {
  try {
    return localStorage.getItem(KEY) === 'male' ? 'male' : 'female'
  } catch {
    return 'female'
  }
}

export function saveSex(sex) {
  try {
    localStorage.setItem(KEY, sex)
  } catch { /* it is chosen again next time */ }
}

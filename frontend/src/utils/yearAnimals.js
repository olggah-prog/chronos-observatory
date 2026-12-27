// The Chinese count of years by twelve animals and five elements, sixty in all. The dates come from chinese_year.py.
// Years have the number of the western year in which they begin; angles on the dial are degrees with the clock from the bottom,
// where the Rat has its place, because the Rat is the north and old Chinese dials have the south at the top.

const DAY = 86400000
const mod = (value, by) => ((value % by) + by) % by

export const CYCLE = 60
export const ANIMALS = [
  { name: 'Rat', chinese: '子', pinyin: 'zi' }, { name: 'Ox', chinese: '丑', pinyin: 'chou' }, { name: 'Tiger', chinese: '寅', pinyin: 'yin' },
  { name: 'Rabbit', chinese: '卯', pinyin: 'mao' }, { name: 'Dragon', chinese: '辰', pinyin: 'chen' }, { name: 'Snake', chinese: '巳', pinyin: 'si' },
  { name: 'Horse', chinese: '午', pinyin: 'wu' }, { name: 'Goat', chinese: '未', pinyin: 'wei' }, { name: 'Monkey', chinese: '申', pinyin: 'shen' },
  { name: 'Rooster', chinese: '酉', pinyin: 'you' }, { name: 'Dog', chinese: '戌', pinyin: 'xu' }, { name: 'Pig', chinese: '亥', pinyin: 'hai' },
]
export const ELEMENTS = [
  { name: 'Wood', color: '#83b58c' }, { name: 'Fire', color: '#e0745c' }, { name: 'Earth', color: '#d3a956' },
  { name: 'Metal', color: '#dfe3e8' }, { name: 'Water', color: '#6f9fd6' },
]
const STEMS = [...'甲乙丙丁戊己庚辛壬癸']
const STEM_NAMES = ['jia', 'yi', 'bing', 'ding', 'wu', 'ji', 'geng', 'xin', 'ren', 'gui']

/** The first year, of the Wood Rat, of the sixty to which a year belongs. */
export const cycleStart = year => year - mod(year - 1984, CYCLE)

/** What a year is called: its place in the sixty, from 0, its animal and element. */
export function nameOfYear(year) {
  const place = mod(year - 1984, CYCLE)
  const stem = place % 10
  return {
    place, animal: place % 12, element: Math.floor(stem / 2), isYang: stem % 2 === 0,
    chinese: STEMS[stem] + ANIMALS[place % 12].chinese, pinyin: `${STEM_NAMES[stem]}-${ANIMALS[place % 12].pinyin}`,
  }
}

/**
 * The Chinese year at a moment: { year, part }, where `part` is how much of it has passed, from 0 to 1. `cycleOf(first)` gives the
 * sixty years from the server, or null while they are not there, and then the result is null too. `moment` is { local, instant }.
 * With `bySun` the year begins at the start of spring, an instant; otherwise with the day of the New Year in the calendar of the place.
 */
export function yearAt(cycleOf, moment, westernYear, bySun) {
  const at = bySun ? moment.instant : moment.local
  for (const year of [westernYear, westernYear - 1]) {
    const start = startOf(cycleOf, year, bySun)
    if (start === null) return null
    if (at >= start) return { year, part: Math.min(0.9999, (at - start) / (endOf(cycleOf, year, bySun) - start)) }
  }
  return null
}

/** When a year begins: a local time, or an instant with `bySun`. Null if it is not known. */
export function startOf(cycleOf, year, bySun) {
  const cycle = cycleOf(cycleStart(year))
  const start = cycle?.[bySun ? 'springs' : 'new_years'][year - cycle.first]
  return start == null ? null : start * (bySun ? 1000 : DAY)
}

/** When a year ends. It is worked out only at the end of the planet data. */
export function endOf(cycleOf, year, bySun) {
  const cycle = cycleOf(cycleStart(year))
  const end = cycle?.[bySun ? 'springs' : 'new_years'][year - cycle.first + 1]
  return end == null ? startOf(cycleOf, year, bySun) + 365.25 * DAY : end * (bySun ? 1000 : DAY)
}

const STATIONS = ['Xingji', 'Xuanxiao', 'Juzi', 'Jianglou', 'Daliang', 'Shichen', 'Chunshou', 'Chunhuo', 'Chunwei', 'Shouxing', 'Dahuo', 'Ximu']

/** Jupiter in its twelve stations: { station, animal, angle }. The first station has the place of the Ox, and they go against the clock. */
export function jupiterAt(cycle, instant) {
  const position = (instant / DAY - cycle.jupiter_from) / cycle.jupiter_step
  const first = Math.max(0, Math.min(cycle.jupiter.length - 2, Math.floor(position)))
  const [a, b] = [cycle.jupiter[first], cycle.jupiter[first + 1]]
  const place = a + (b - a) * (position - first)
  const station = mod(Math.floor(place), 12)
  return { station: STATIONS[station], animal: mod(1 - station, 12), angle: 45 - place * 30 }
}

export const point = (angle, radius) => ({ x: -radius * Math.sin(angle * Math.PI / 180), y: radius * Math.cos(angle * Math.PI / 180) })

export const SPIRAL = { inner: 34, step: 7 } // the sixty years make five turns, each further out

/** The place on the spiral for a number of years from the beginning of the sixty. `out` is the distance from its line. */
export function onSpiral(years, out = 0) {
  const angle = years * 30 - 15
  return { angle, ...point(angle, SPIRAL.inner + SPIRAL.step * years / 12 + out) }
}

/** The line of one year on the spiral. */
export const yearLine = place => 'M' + Array.from({ length: 9 }, (_, i) => onSpiral(place + 0.03 + 0.94 * i / 8)).map(({ x, y }) => `${x.toFixed(2)},${y.toFixed(2)}`).join('L')

/** The animals that go together with one, a third of the circle away, and the one opposite. */
export const friendsOf = animal => [mod(animal + 4, 12), mod(animal + 8, 12)].sort((a, b) => a - b)
export const rivalOf = animal => mod(animal + 6, 12)

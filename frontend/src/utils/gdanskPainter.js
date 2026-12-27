// Draws the calendar disc of the Gdansk clock. The pointer is on the left, the days go down from it, and the disc turns with the clock,
// by a day in a day. Lengths are in units of the drawing, where the disc has the radius RADIUS.

import GLYPHS from '../data/astro_glyphs.json'
import { brightPlanet } from './brightness'
import { CYCLE, DAYS, DISC_YEARS, FEAST_OF, SLOTS, SYLLABLES, letterOf, roman, romanDate, slotOf } from './gdanskClock'
import { litMoonPath } from './moon'
import { ZODIAC_META } from './planets'
import { norm } from './skyYear'
import { t } from '../i18n'

export const RADIUS = 200
const MARGIN = 9 // for the pointer, outside of the disc
const STEP = 2 * Math.PI / SLOTS
const GOLD = '214,172,108'
const PALE = '240,222,190'
const [DISC, PLATE] = ['#12100d', '#0a1620']
const SERIF = 'Georgia, "Times New Roman", serif'
const MONTHS = ['IANUARIUS', 'FEBRUARIUS', 'MARTIUS', 'APRILIS', 'MAIUS', 'IUNIUS', 'IULIUS', 'AUGUSTUS', 'SEPTEMBER', 'OCTOBER', 'NOVEMBER', 'DECEMBER']
const WIDE = 18 // of the ring for one cycle of 19 years
const CYCLES = 176 // where the rings for the new moons begin
const CELLS = [3.2, 7.4, 11.4, WIDE] // inside of it: the years, the golden number, hours and minutes
const PLATE_EDGE = 72
const WINDOW = { outer: 69, inner: 32 }
// The numbers in the window of the small disc: where the middle of each is, and its name when there is room.
const NUMBERS = [['year', 62.5, 'year'], ['solar', 53, 'Sun'], ['letters', 46.5, 'Sunday'], ['golden', 40, 'Moon'], ['indiction', 34.8, 'tax']]
const DOTS = 27.5
const RAYS = [16, 23]

/** The rings: { part, outer, inner }; `part` is the line of the list that tells about it. */
export const RINGS = [
  { part: 'letter', outer: RADIUS, inner: 194 },
  { part: 'roman', outer: 194, inner: 186 },
  { part: 'verse', outer: 186, inner: CYCLES },
  { part: 'moon', outer: CYCLES, inner: CYCLES - 4 * WIDE },
  { part: 'feast', outer: CYCLES - 4 * WIDE, inner: 84 },
  { part: 'sun', outer: 84, inner: PLATE_EDGE },
  { part: 'year', outer: PLATE_EDGE, inner: RAYS[1] + 1.5 },
  { part: 'phase', outer: RAYS[1] + 1.5, inner: 0 },
]

/** Where the disc lies in a window of this size, whole or near. Near, it is its left edge that is seen, or the inner rings when they are `chosen`. */
export function discView(width, tall, near, chosen) {
  const unit = Math.min(width, tall) / 2 / (RADIUS + MARGIN)
  if (!near) return { x: width / 2 + (MARGIN - 4) * unit / 2, y: tall / 2, unit, near }
  // From the edge to the small disc on a large screen; on a phone as much as can be read.
  const large = Math.max(width / 142, 4.4)
  const inner = ['feast', 'sun', 'year'].includes(chosen)
  return { x: chosen === 'phase' ? width / 2 : (inner ? 106 : RADIUS + MARGIN) * large, y: tall / 2, unit: large, near, isEdge: !inner && chosen !== 'phase' }
}

export function partAt({ x, y, unit }, left, top) {
  const away = Math.hypot(left - x, top - y) / unit
  return RINGS.find(ring => away <= ring.outer && away > ring.inner)?.part || null
}

function write(pen, text, x, size, most, align = 'center', y = 0) {
  pen.font = `${size}px ${SERIF}`
  pen.textAlign = align
  pen.fillText(text, x, y, most)
}

// Letters along a circle with their feet to the middle, so they go with the clock, against the days.
function writeAround(pen, text, radius, size, slot, spacing) {
  pen.font = `${size}px ${SERIF}`
  pen.textAlign = 'center'
  const start = slot + (text.length - 1) * spacing / 2
  ;[...text].forEach((letter, i) => {
    pen.save()
    pen.rotate(-(start - i * spacing) * STEP)
    pen.translate(-radius, 0)
    pen.rotate(-Math.PI / 2)
    pen.fillText(letter, 0, 0)
    pen.restore()
  })
}

function ring(pen, radius, alpha = 0.5, width = 0.3) {
  pen.beginPath()
  pen.arc(0, 0, radius, 0, 2 * Math.PI)
  pen.strokeStyle = `rgba(${GOLD},${alpha})`
  pen.lineWidth = width
  pen.stroke()
}

/** What has to be written on the disc, slot by slot. `sunDegrees` are the longitudes of the Sun at the noons of the year. */
export function discContents({ start, moons, numbers, sunDegrees }) {
  const cells = Array.from({ length: SLOTS }, () => [])
  for (const moon of moons) cells[moon.slot].push(moon)
  return { start, cells, numbers, sunDegrees, easter: numbers.easter && slotOf(numbers.easter) }
}

// One day from the edge to the small disc. The pen is turned so that the day is on the left and is read from left to right.
function drawDay(pen, contents, slot, { today, small }) {
  const { cells, numbers, sunDegrees, easter, start } = contents
  const pale = alpha => `rgba(${today ? '255,255,255' : PALE},${today ? 1 : alpha})`
  const letter = letterOf(slot)
  // Before the leap day the first letter is for the Sundays, and after it the second. The second also covers most of 1582.
  const isSunday = letter === (numbers.letters.length > 1 && slot < 59 ? numbers.letters[0] : numbers.letters.at(-1))
  if (isSunday) {
    pen.fillStyle = `rgba(${GOLD},0.9)`
    pen.fillRect(-RADIUS, -1.7, 6, 3.4)
  }
  pen.fillStyle = isSunday ? DISC : pale(0.65)
  write(pen, letter, -197, 3.1)

  const { mark } = romanDate(DAYS[slot])
  if (mark) {
    pen.fillStyle = `rgba(${GOLD},1)`
    write(pen, mark, -190, 4.2)
  }
  const { text } = SYLLABLES[slot]
  pen.fillStyle = pale(FEAST_OF[slot] ? 0.95 : 0.55)
  write(pen, text, -181, 3, 9)

  const nowCycle = Math.floor((numbers.year - start) / CYCLE)
  for (let cycle = 0; cycle < 4; cycle++) {
    const inCell = cells[slot].filter(moon => moon.cycle === cycle)
    const left = -CYCLES + cycle * WIDE
    inCell.forEach((moon, i) => {
      const isNow = cycle === nowCycle && moon.golden === numbers.golden
      const size = inCell.length > 1 ? 1.5 : 2.5
      const y = inCell.length > 1 ? (i - 0.5) * 1.45 : 0
      if (isNow) {
        pen.fillStyle = `rgba(${GOLD},0.28)`
        pen.fillRect(left + CELLS[0], -1.35, WIDE - CELLS[0], 2.7)
      }
      pen.fillStyle = isNow ? '#fff' : `rgba(${GOLD},${today ? 1 : 0.85})`
      write(pen, roman(moon.golden), left + (CELLS[0] + CELLS[1]) / 2, size, 3.8, 'center', y)
      pen.fillStyle = isNow ? '#fff' : pale(0.6)
      write(pen, roman(moon.hours) || '0', left + (CELLS[1] + CELLS[2]) / 2, size, 3.6, 'center', y)
      write(pen, roman(moon.minutes) || '0', left + (CELLS[2] + CELLS[3]) / 2, size, 6.1, 'center', y)
    })
  }

  const feast = slot === easter ? 'Easter' : FEAST_OF[slot]
  if (feast) {
    pen.fillStyle = slot === easter ? '#fff' : pale(0.75)
    write(pen, feast, -102.8, slot === easter ? 2.4 : 1.65, 18, 'left')
  }
  if (sunDegrees && !small) {
    pen.fillStyle = pale(0.7)
    write(pen, String(Math.floor(sunDegrees[slot] % 30)), -81.5, 1.45)
  }
}

function drawSigns(pen, sunDegrees) {
  const signOf = slot => Math.floor(norm(sunDegrees[slot]) / 30) % 12
  for (let slot = 0; slot < SLOTS; slot++) {
    if (signOf(slot) === signOf((slot + SLOTS - 1) % SLOTS)) continue
    pen.save()
    pen.rotate(-slot * STEP)
    pen.beginPath()
    pen.moveTo(-84, 0)
    pen.lineTo(-PLATE_EDGE, 0)
    pen.strokeStyle = `rgba(${GOLD},0.9)`
    pen.lineWidth = 0.4
    pen.stroke()
    pen.rotate(-15.2 * STEP)
    pen.translate(-75.8, 0)
    pen.scale(0.0065, 0.0065)
    pen.fillStyle = `rgba(${PALE},0.9)`
    pen.fill(new Path2D(GLYPHS[ZODIAC_META[signOf(slot)].name]))
    pen.restore()
  }
}

/** The disc with everything on it, around 0,0 and turned by `position` slots. `slots` are those to be written. */
export function drawDisc(pen, contents, position, { slots, small }) {
  pen.save()
  pen.textBaseline = 'middle'
  pen.beginPath()
  pen.arc(0, 0, RADIUS, 0, 2 * Math.PI)
  pen.fillStyle = DISC
  pen.fill()
  pen.rotate(position * STEP)
  const { start, sunDegrees } = contents

  pen.beginPath()
  for (const slot of slots) {
    const isFirst = DAYS[slot].day === 1
    const [sin, cos] = [Math.sin(slot * STEP), Math.cos(slot * STEP)]
    if (isFirst) continue
    pen.moveTo(-RADIUS * cos, RADIUS * sin)
    pen.lineTo(-84 * cos, 84 * sin)
  }
  pen.strokeStyle = `rgba(${GOLD},0.13)`
  pen.lineWidth = 0.2
  pen.stroke()
  pen.beginPath()
  DAYS.forEach(({ day }, slot) => {
    if (day !== 1) return
    pen.moveTo(-RADIUS * Math.cos(slot * STEP), RADIUS * Math.sin(slot * STEP))
    pen.lineTo(-84 * Math.cos(slot * STEP), 84 * Math.sin(slot * STEP))
  })
  pen.strokeStyle = `rgba(${GOLD},0.6)`
  pen.lineWidth = 0.35
  pen.stroke()

  for (const slot of slots) {
    pen.save()
    pen.rotate(-(slot + 0.5) * STEP)
    drawDay(pen, contents, slot, { small })
    pen.restore()
  }
  pen.fillStyle = `rgba(${PALE},0.85)`
  MONTHS.forEach((name, i) => writeAround(pen, name, 190, 4.4, slotOf({ month: i + 1, day: 1 }) + 21, 1.35))
  for (let cycle = 0; cycle < 4; cycle++) {
    const from = start + cycle * CYCLE
    const span = `${yearText(from)} – ${yearText(from + CYCLE - 1)}`
    const radius = CYCLES - cycle * WIDE - CELLS[0] / 2
    pen.fillStyle = `rgba(${PALE},0.75)`
    for (let i = 0; i < 12; i++) writeAround(pen, span, radius, 2.4, (i + 0.5) * SLOTS / 12, 200 / radius * 0.43)
  }
  if (sunDegrees) drawSigns(pen, sunDegrees)
  for (const { outer, part } of RINGS.slice(0, 7)) ring(pen, outer, part === 'letter' ? 0.9 : 0.55, part === 'letter' ? 0.7 : 0.35)
  for (let cycle = 1; cycle < 4; cycle++) ring(pen, CYCLES - cycle * WIDE, 0.55, 0.35)
  for (let cycle = 0; cycle < 4; cycle++) for (const cell of CELLS.slice(0, 3)) ring(pen, CYCLES - cycle * WIDE - cell, 0.2, 0.2)
  pen.restore()
}

const yearText = year => year < 1 ? t`${1 - year} BC` : String(year)

/** What stands still on the disc: the pointer with the day of today, and the plate over the small disc with the years. */
export function drawPlate(pen, contents, { position, turning, numbersOf, elongation, chosen, brightness, near }) {
  pen.save()
  pen.textBaseline = 'middle'
  const slot = Math.min(SLOTS - 1, Math.floor(position))
  const { numbers } = contents

  // The day of today, bright, moves through the frame of the pointer.
  pen.save()
  pen.rotate((position - slot - 0.5) * STEP)
  pen.beginPath()
  pen.moveTo(-84, 0)
  pen.arc(0, 0, RADIUS, Math.PI - STEP / 2, Math.PI + STEP / 2)
  pen.arc(0, 0, PLATE_EDGE, Math.PI + STEP / 2, Math.PI - STEP / 2, true)
  pen.closePath()
  pen.fillStyle = `rgba(${GOLD},0.22)`
  pen.fill()
  drawDay(pen, contents, slot, { today: true, small: !near })
  pen.restore()

  if (chosen) {
    pen.beginPath()
    for (const { part, outer, inner } of RINGS) {
      if (part === chosen || outer <= PLATE_EDGE) continue
      pen.moveTo(outer, 0)
      pen.arc(0, 0, outer, 0, 2 * Math.PI)
      pen.moveTo(inner, 0)
      pen.arc(0, 0, inner, 0, 2 * Math.PI, true)
    }
    pen.fillStyle = 'rgba(3,7,13,0.62)'
    pen.fill('evenodd')
  }

  pen.beginPath()
  pen.arc(0, 0, PLATE_EDGE, 0, 2 * Math.PI)
  pen.fillStyle = PLATE
  pen.fill()
  ring(pen, PLATE_EDGE, 1, 0.8)
  pen.fillStyle = `rgb(${GOLD})`
  pen.strokeStyle = `rgb(${GOLD})`
  pen.beginPath()
  pen.moveTo(-RADIUS - 0.8, 0)
  pen.lineTo(-RADIUS - 7, -2.6)
  pen.lineTo(-RADIUS - 7, 2.6)
  pen.closePath()
  pen.fill()

  // The small disc has a sector for each of the 76 years, and is seen through a window.
  const strong = part => !chosen || chosen === part ? 1 : 0.4
  pen.globalAlpha = strong('year')
  const half = 3.1
  pen.save()
  pen.beginPath()
  pen.rect(-WINDOW.outer, -half, WINDOW.outer - WINDOW.inner, 2 * half)
  pen.fillStyle = DISC
  pen.fill()
  pen.clip()
  for (const ahead of [0, 1]) {
    const row = ahead ? numbersOf(numbers.year + 1) : numbers
    pen.save()
    pen.rotate((turning - ahead) * 2 * Math.PI / DISC_YEARS * 1.6)
    pen.fillStyle = `rgb(${PALE})`
    for (const [name, at] of NUMBERS) write(pen, name === 'year' ? yearText(row.year) : String(row[name]), -at, 4.3, name === 'year' ? 11.5 : 5.8)
    pen.restore()
  }
  pen.restore()
  pen.lineWidth = 0.5
  pen.strokeRect(-WINDOW.outer, -half, WINDOW.outer - WINDOW.inner, 2 * half)
  if (near) {
    pen.fillStyle = `rgba(${GOLD},0.9)`
    for (const [, at, label] of NUMBERS) write(pen, label, -at, 2, 6.6, 'center', -half - 2)
  }

  // Around the Moon a dot for each year of its cycle of 19, and a ray for each year of the Sun's cycle of 28.
  for (let i = 1; i <= CYCLE; i++) {
    const angle = i / CYCLE * 2 * Math.PI - Math.PI / 2
    pen.beginPath()
    pen.arc(DOTS * Math.cos(angle), DOTS * Math.sin(angle), i === numbers.golden ? 1.4 : 0.55, 0, 2 * Math.PI)
    pen.fillStyle = i === numbers.golden ? '#fff' : `rgba(${GOLD},0.6)`
    pen.fill()
  }
  for (let i = 1; i <= 28; i++) {
    const angle = i / 28 * 2 * Math.PI - Math.PI / 2
    const isNow = i === numbers.solar
    pen.beginPath()
    pen.moveTo(RAYS[0] * Math.cos(angle), RAYS[0] * Math.sin(angle))
    pen.lineTo((RAYS[1] - (i % 2 && !isNow ? 2.5 : 0)) * Math.cos(angle), (RAYS[1] - (i % 2 && !isNow ? 2.5 : 0)) * Math.sin(angle))
    pen.strokeStyle = isNow ? '#fff' : `rgba(${GOLD},0.7)`
    pen.lineWidth = isNow ? 1.2 : 0.6
    pen.stroke()
  }
  pen.globalAlpha = strong('phase')
  if (elongation !== null) {
    const color = brightPlanet('Moon', '#cfd8e2', brightness)
    pen.beginPath()
    pen.arc(0, 0, 11.5, 0, 2 * Math.PI)
    pen.fillStyle = '#0b0f16'
    pen.fill()
    pen.strokeStyle = color
    pen.lineWidth = 0.5
    pen.stroke()
    pen.fillStyle = color
    pen.fill(new Path2D(litMoonPath(elongation, 11.5)))
  }
  pen.restore()
}

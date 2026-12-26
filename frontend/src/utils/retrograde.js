import { distanceToLine } from './highlight'

// The letter R beside the symbol of a retrograde planet.

// The nodes move backwards nearly all the time, so on them the letter would say nothing.
export const isMarkedRetrograde = ({ name, retrograde }) => Boolean(retrograde) && name !== 'NNode' && name !== 'SNode'

export const MARK_SIZE = 11
const MARK_HALF = { x: 3.8, y: 4 }
const GLYPH_HALF = { x: 8, y: 10.5 }
const labelHalf = label => ({ x: label.length * 4.5, y: 5 })

// Where the letter can stand, from the centre of the symbol, the usual place first.
const PLACES = [[14, 7.5], [14, -7.5], [-14, 7.5], [-14, -7.5], [15, 0], [-15, 0], [0, 16.5], [0, -16.5]]
const ENOUGH = 1.5 // empty space around the letter

const boxGap = (a, halfA, b, halfB) =>
  Math.hypot(Math.max(0, Math.abs(a.x - b.x) - halfA.x - halfB.x), Math.max(0, Math.abs(a.y - b.y) - halfA.y - halfB.y))

const pointerGap = (p, pointer) =>
  Math.min(...pointer.slice(1).map((corner, i) => distanceToLine(p, pointer[i], corner))) - MARK_HALF.y

/**
 * Finds a place for the letter of every retrograde planet, clear of the other symbols, their
 * pointers and letters: the first clear one, or the emptiest if there is none.
 * `symbols` are { name, label, at, pointer }. Gives { x, y } from the centre of the symbol, by name.
 */
export function placeMarks(symbols) {
  const placed = []
  return Object.fromEntries(symbols.filter(isMarkedRetrograde).map(item => {
    const options = PLACES.map(([x, y]) => {
      const p = { x: item.at.x + x, y: item.at.y + y }
      const gap = Math.min(
        ...symbols.filter(other => other !== item).map(other => boxGap(p, MARK_HALF, other.at, other.label ? labelHalf(other.label) : GLYPH_HALF)),
        ...symbols.map(other => pointerGap(p, other.pointer)),
        ...placed.map(other => boxGap(p, MARK_HALF, other, MARK_HALF)),
      )
      return { x, y, p, gap }
    })
    const best = options.find(({ gap }) => gap >= ENOUGH) || options.reduce((a, b) => b.gap > a.gap ? b : a)
    placed.push(best.p)
    return [item.name, { x: best.x, y: best.y }]
  }))
}

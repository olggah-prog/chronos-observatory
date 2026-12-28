import { useEffect, useMemo, useRef } from 'react'
import FIGURES from '../data/sky_figures.json'
import { useStars } from '../hooks/useStars'
import { CANVAS_FONT, t } from '../i18n'
import { yearName } from '../utils/calendar'
import { unit } from '../utils/realSky'
import { FIRST, LAST, nearestStar, onMap, passages, poleOf, poleWay, starPlace, yearAt } from '../utils/poleStars'

const REACH = 41 // degrees from the centre to the edge
const FAINTEST = 4.7
const SHOWN = ['Ursa Minor', 'Ursa Major', 'Draco', 'Cepheus', 'Cassiopeia', 'Cygnus', 'Lyra', 'Hercules']
const GOLD = '#ffd36b'
const MARKS = [-9999, -7999, -5999, -3999, -1999, 1, 2000, 4000, 6000, 8000, 10000, 12000]

/**
 * The northern sky with the way of its pole through the ages. `year` is where the pole is now, and `onYear` is called for a click or a pull on that way.
 * A `small` one has fewer words.
 */
export default function PoleMap({ year, size, small = false, label, onYear }) {
  const canvas = useRef(null)
  const stars = useStars()
  const figures = useMemo(() => FIGURES.constellations.filter(({ name }) => SHOWN.includes(name)), [])
  // In thousands of years the own motions of the stars can be seen.
  const age = Math.round(year / 100) * 100 - 2000
  const sky = useMemo(() => {
    if (!stars) return null
    const at = i => onMap(unit([0, 1, 2].map(axis => stars.places[i * 3 + axis] + stars.motions[i * 3 + axis] * age)))
    const dots = []
    for (let i = 0; i < stars.count && stars.magnitudes[i] <= FAINTEST; i++) {
      const place = at(i)
      if (Math.hypot(...place) < REACH) dots.push({ place, magnitude: stars.magnitudes[i], color: `rgb(${stars.colors.slice(i * 3, i * 3 + 3).join(',')})` })
    }
    return { dots, lines: figures.flatMap(({ lines }) => lines.map(line => line.map(at))) }
  }, [stars, age])

  useEffect(() => {
    const ratio = window.devicePixelRatio || 1
    const pixels = Math.round(size * ratio)
    if (canvas.current.width !== pixels) Object.assign(canvas.current, { width: pixels, height: pixels })
    const pen = canvas.current.getContext('2d')
    pen.setTransform(ratio, 0, 0, ratio, 0, 0)
    pen.clearRect(0, 0, size, size)
    const middle = size / 2
    const scale = (middle - 1) / REACH
    const at = ([x, y]) => [middle + x * scale, middle + y * scale]
    const thick = Math.max(1, size / 620)
    const letters = small ? 10 : Math.max(10, Math.min(14, size / 46))
    const circle = (point, radius) => { pen.beginPath(); pen.arc(...point, radius, 0, 2 * Math.PI) }

    pen.save()
    circle([middle, middle], middle - 1)
    pen.fillStyle = '#07111d'
    pen.fill()
    pen.clip()
    if (sky) {
      pen.strokeStyle = 'rgba(160,184,214,0.24)'
      pen.lineWidth = thick * 0.9
      pen.beginPath()
      for (const [from, to] of sky.lines) { pen.moveTo(...at(from)); pen.lineTo(...at(to)) }
      pen.stroke()
      for (const { place, magnitude, color } of sky.dots) {
        circle(at(place), Math.max(0.5, 2.9 - magnitude * 0.48) * (small ? 0.7 : thick * 1.05))
        pen.fillStyle = color
        pen.globalAlpha = Math.min(1, 1.25 - magnitude * 0.15)
        pen.fill()
      }
      pen.globalAlpha = 1
    }
    pen.restore()

    // The way of the pole, with a mark for each thousand years.
    const way = poleWay()
    pen.strokeStyle = 'rgba(255,211,107,0.55)'
    pen.lineWidth = thick
    pen.beginPath()
    way.forEach(({ at: point }, i) => pen[i ? 'lineTo' : 'moveTo'](...at(point)))
    pen.stroke()
    pen.font = `${letters - 1}px ${CANVAS_FONT}`
    pen.textAlign = 'center'
    pen.textBaseline = 'middle'
    if (!small) for (let mark = -11999; mark < LAST; mark += 1000) {
      const point = onMap(poleOf(mark < 1 ? mark : mark - 1 || 1))
      const length = Math.hypot(...point)
      const inward = part => at(point.map(value => value * (1 - part / length)))
      pen.beginPath()
      pen.moveTo(...at(point))
      pen.lineTo(...inward(0.7))
      pen.stroke()
    }
    if (!small) for (const mark of MARKS) {
      const point = onMap(poleOf(mark))
      const length = Math.hypot(...point)
      pen.fillStyle = 'rgba(203,213,225,0.75)'
      // As far inside as its width needs.
      const inside = 1.8 + (pen.measureText(yearName(mark)).width / 2 * Math.abs(point[0] / length) + letters / 2) / scale
      pen.fillText(yearName(mark), ...at(point.map(value => value * (1 - inside / length))))
    }

    // The pole stars, each with its name outside the way.
    const now = nearestStar(year)
    const pole = at(onMap(poleOf(year)))
    const names = new Set(passages().map(({ name }) => name))
    pen.font = `${letters}px ${CANVAS_FONT}`
    for (const name of new Set([...names, now.name])) {
      const isNow = name === now.name && now.isPole
      if (!names.has(name) && !isNow) continue
      if (small && !isNow && !['Thuban', 'Polaris', 'Vega', 'Kochab'].includes(name)) continue
      const place = onMap(starPlace(name, year))
      const point = at(place)
      circle(point, isNow ? 3.4 * thick : 2.4 * thick)
      pen.fillStyle = isNow ? GOLD : '#fff'
      pen.fill()
      if (isNow) {
        pen.strokeStyle = GOLD
        pen.lineWidth = thick
        pen.beginPath()
        pen.moveTo(...pole)
        pen.lineTo(...point)
        pen.stroke()
      }
      // Beside the star, on the side away from the way of the pole and its years, but inside the round.
      const right = (place[0] > -2) === (Math.hypot(...place) > 22)
      const wide = pen.measureText(t(name)).width
      const gap = (isNow ? 17 : 8) * thick
      const left = right ? point[0] + gap : point[0] - gap - wide
      const half = Math.sqrt(Math.max(0, (middle - 4) ** 2 - (point[1] - middle) ** 2))
      const start = Math.max(middle - half, Math.min(middle + half - wide, left))
      const covers = start < point[0] + 4 && start + wide > point[0] - 4
      pen.textAlign = 'left'
      pen.lineWidth = 3
      pen.strokeStyle = 'rgba(7,17,29,0.85)'
      pen.lineJoin = 'round'
      const height = point[1] + (covers ? (place[1] > 0 ? 1 : -1) * letters * 1.1 : 0)
      pen.strokeText(t(name), start, height)
      pen.fillStyle = isNow ? GOLD : '#e2e8f0'
      pen.fillText(t(name), start, height)
    }

    // The pole itself, a cross in a ring: the point that stands still while the sky turns.
    const wide = (small ? 5 : 8) * thick
    circle(pole, wide)
    pen.strokeStyle = GOLD
    pen.lineWidth = 1.5 * thick
    pen.stroke()
    pen.beginPath()
    for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      pen.moveTo(pole[0] + x * wide, pole[1] + y * wide)
      pen.lineTo(pole[0] + x * wide * 1.6, pole[1] + y * wide * 1.6)
    }
    pen.stroke()
  }, [sky, year, size, small])

  const pick = event => {
    if (!onYear || !event.buttons) return
    const box = canvas.current.getBoundingClientRect()
    const point = [event.clientX - box.left, event.clientY - box.top].map(value => (value / box.width * 2 - 1) * REACH)
    const away = Math.hypot(...point)
    if (event.type === 'pointerdown') {
      if (away < 14 || away > 34) return
      canvas.current.setPointerCapture(event.pointerId)
    } else if (!canvas.current.hasPointerCapture(event.pointerId)) return
    onYear(Math.max(FIRST, Math.min(LAST, yearAt(point))))
  }
  return <canvas ref={canvas} role="img" aria-label={label} onPointerDown={pick} onPointerMove={pick} style={{ width: size, height: size, touchAction: onYear ? 'pan-y' : undefined }} className={'block ' + (onYear ? 'cursor-pointer' : '')}/>
}

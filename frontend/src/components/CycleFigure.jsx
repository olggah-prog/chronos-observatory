import { useEffect, useRef } from 'react'
import GLYPHS from '../data/astro_glyphs.json'
import { directionOf, stateAt } from '../utils/planetCycle'
import { ZODIAC_META } from '../utils/planets'

const SUN = '#ffd36b'
const EARTH = '#a9cdf2'

/**
 * The way of a planet around the Earth, true to scale, in the ring of the zodiac. The way up to the moment `part` is bright,
 * and the rest is faint. `cycle` is from readCycle(). With `detailed` it has the signs and a line to the degree of the planet.
 */
export default function CycleFigure({ cycle, part, color, size, detailed, label }) {
  const canvas = useRef(null)
  const still = useRef(null) // what stays the same while time moves
  const ratio = window.devicePixelRatio || 1
  const pixels = Math.round(size * ratio)
  const middle = size / 2
  const ring = middle - 1
  const band = detailed ? Math.max(18, size * 0.042) : 5
  const scale = (ring - band - (detailed ? 8 : 4)) / cycle.reach
  const dense = cycle.places.length / size > 8 || cycle.body === 'Uranus'
  const at = ([x, y]) => [middle + x * scale, middle + y * scale]

  function sheet(canvas) {
    if (canvas.width !== pixels) canvas.width = canvas.height = pixels
    const context = canvas.getContext('2d')
    context.setTransform(ratio, 0, 0, ratio, 0, 0)
    context.clearRect(0, 0, size, size)
    context.lineJoin = 'round'
    return context
  }

  function trace(context, way, end = way.length - 1, tip) {
    context.beginPath()
    for (let i = 0; i <= end; i++) context.lineTo(middle + way[i][0] * scale, middle + way[i][1] * scale)
    if (tip) context.lineTo(...at(tip))
  }

  function dot(context, point, radius, color) {
    context.beginPath()
    context.arc(...at(point), radius, 0, 2 * Math.PI)
    context.fillStyle = color
    context.fill()
  }

  useEffect(() => {
    still.current ||= document.createElement('canvas')
    const context = sheet(still.current)
    context.strokeStyle = 'rgba(200,214,235,0.3)'
    context.lineWidth = 0.7
    for (const radius of detailed ? [ring, ring - band] : [ring]) {
      context.beginPath()
      context.arc(middle, middle, radius, 0, 2 * Math.PI)
      context.stroke()
    }
    ZODIAC_META.forEach(({ name }, i) => {
      const [x, y] = directionOf(i * 30)
      context.beginPath()
      context.moveTo(middle + x * ring, middle + y * ring)
      context.lineTo(middle + x * (ring - band), middle + y * (ring - band))
      context.stroke()
      if (!detailed) return
      const [mx, my] = directionOf(i * 30 + 15)
      context.save()
      context.translate(middle + mx * (ring - band / 2), middle + my * (ring - band / 2))
      context.scale(band * 0.62 / 1000, band * 0.62 / 1000)
      context.fillStyle = 'rgba(214,223,236,0.7)'
      context.fill(new Path2D(GLYPHS[name]))
      context.restore()
    })
    if (cycle.sunWay) {
      trace(context, cycle.sunWay, Math.min(cycle.sunWay.length - 1, Math.ceil(366 * 86400000 / (cycle.length / (cycle.sunWay.length - 1)))))
      context.strokeStyle = SUN
      context.globalAlpha = 0.3
      context.lineWidth = 0.7
      context.stroke()
    }
    trace(context, cycle.way)
    context.strokeStyle = color
    context.globalAlpha = dense ? 0.38 : 0.36
    context.lineWidth = dense ? 0.5 : 0.8
    context.stroke()
    context.globalAlpha = 1
  }, [cycle, color, size, detailed])

  useEffect(() => {
    const context = sheet(canvas.current)
    context.drawImage(still.current, 0, 0, size, size)
    const inside = part >= 0 && part <= 1 // time can have left the cycle before the next one has come
    const { index, point, sun, longitude } = stateAt(cycle, Math.max(0, Math.min(1, part)))
    if (inside) {
      trace(context, cycle.way, index, point)
      context.strokeStyle = color
      if (!dense) {
        context.globalAlpha = 0.16
        context.lineWidth = detailed ? 5 : 3
        context.stroke()
      }
      context.globalAlpha = dense ? 0.85 : 1
      context.lineWidth = (dense ? 0.6 : 1.2) * (detailed ? 1 : 0.8)
      context.stroke()
      context.globalAlpha = 1
      if (detailed) {
        const [x, y] = directionOf(longitude)
        context.beginPath()
        context.moveTo(middle, middle)
        context.lineTo(middle + x * (ring - band), middle + y * (ring - band))
        context.strokeStyle = 'rgba(226,232,240,0.55)'
        context.lineWidth = 0.8
        context.setLineDash([2, 4])
        context.stroke()
        context.setLineDash([])
      }
      if (sun) dot(context, sun, detailed ? 4.5 : 2.5, SUN)
      dot(context, point, detailed ? 5 : 3, '#fff')
    }
    dot(context, [0, 0], detailed ? 4 : 2.5, EARTH)
  })

  return <canvas ref={canvas} role="img" aria-label={label} style={{ width: size, height: size }} className="block mx-auto"/>
}

import { useEffect, useRef } from 'react'
import { geoOrthographic, geoPath } from 'd3-geo'
import { feature } from 'topojson-client'
import landAtlas from 'world-atlas/land-110m.json'
import { CANVAS_FONT, t } from '../i18n'
import { parallelOf, placeOn } from '../utils/sunlight'

const LAND = feature(landAtlas, landAtlas.objects.land)
const RAD = Math.PI / 180
const GOLD = '255,211,107'
const WHITE = '226,232,240'
const RAYS = 7

/**
 * The Earth from the side, with the Sun on the left, so that the lean of its axis is seen. `sun` is from sunOver(). The golden circle is where the
 * Sun passes overhead on this day, and the white one that of `place` ({ name, latitude, longitude }, or null): its bright part is the day there.
 * The picture is `tall` as a part of its `width`.
 */
export default function SeasonGlobe({ sun, place, width, tall: part, label }) {
  const canvas = useRef(null)
  const tall = Math.round(width * part)

  useEffect(() => {
    const ratio = window.devicePixelRatio || 1
    Object.assign(canvas.current, { width: Math.round(width * ratio), height: Math.round(tall * ratio) })
    const pen = canvas.current.getContext('2d')
    pen.setTransform(ratio, 0, 0, ratio, 0, 0)
    const radius = Math.min(tall * 0.395, width * 0.29) // with room at the right for the names
    const [x, y] = [width * 0.53, tall / 2]
    const at = point => [x + point.x * radius, y + point.y * radius]
    const thick = Math.max(1, width / 420)

    // The light of the Sun, which is far away: all its rays are parallel.
    const glow = pen.createRadialGradient(0, y, 0, 0, y, width * 0.3)
    glow.addColorStop(0, `rgba(${GOLD},0.34)`)
    glow.addColorStop(1, `rgba(${GOLD},0)`)
    pen.fillStyle = glow
    pen.fillRect(0, 0, width * 0.3, tall)
    for (let i = 0; i < RAYS; i++) {
      const off = ((i + 0.5) / RAYS * 2 - 1) * 0.97
      const [end, height] = [x - radius * Math.sqrt(1 - off * off) - 5, y + off * radius]
      const color = pen.createLinearGradient(0, 0, end, 0)
      color.addColorStop(0, `rgba(${GOLD},0.12)`)
      color.addColorStop(1, `rgba(${GOLD},0.75)`)
      pen.strokeStyle = color
      pen.lineWidth = thick * 0.8
      pen.beginPath()
      pen.moveTo(0, height)
      pen.lineTo(end, height)
      pen.moveTo(end - 4 * thick, height - 2.5 * thick)
      pen.lineTo(end, height)
      pen.lineTo(end - 4 * thick, height + 2.5 * thick)
      pen.stroke()
    }

    // The axis, behind the globe where it leans away.
    const [north, south] = [placeOn(sun, 0, 90), placeOn(sun, 0, -90)]
    const axis = pole => {
      const [from, to] = [at(pole), at({ x: pole.x * 1.17, y: pole.y * 1.17 })]
      pen.beginPath()
      pen.moveTo(...from)
      pen.lineTo(...to)
      pen.strokeStyle = `rgba(${WHITE},0.75)`
      pen.lineWidth = thick * 1.2
      pen.stroke()
    }
    if (north.depth <= 0) axis(north)
    if (south.depth <= 0) axis(south)

    pen.save()
    pen.beginPath()
    pen.arc(x, y, radius, 0, 2 * Math.PI)
    pen.clip()
    pen.fillStyle = '#1b3047'
    pen.fillRect(x - radius, y - radius, 2 * radius, 2 * radius)
    const [across, along, up] = sun.front
    const projection = geoOrthographic().rotate([-Math.atan2(along, across) / RAD, -Math.asin(up) / RAD, Math.atan2(-north.x, -north.y) / RAD]).translate([x, y]).scale(radius).clipAngle(90)
    pen.beginPath()
    geoPath(projection, pen)(LAND)
    pen.fillStyle = '#3d5670'
    pen.fill()
    pen.strokeStyle = 'rgba(200,216,235,0.38)'
    pen.lineWidth = 0.4 * thick
    pen.stroke()
    // The night begins softly, as dusk does.
    const night = pen.createLinearGradient(x - radius * 0.02, 0, x + radius * 0.2, 0)
    night.addColorStop(0, 'rgba(3,7,13,0)')
    night.addColorStop(0.12, 'rgba(3,7,13,0.5)')
    night.addColorStop(1, 'rgba(3,7,13,0.86)')
    pen.fillStyle = night
    pen.fillRect(x - radius * 0.02, y - radius, radius * 1.02, 2 * radius)
    pen.restore()
    pen.beginPath()
    pen.arc(x, y, radius, 0, 2 * Math.PI)
    pen.strokeStyle = 'rgba(200,214,235,0.32)'
    pen.lineWidth = 0.8
    pen.stroke()

    const circle = (latitude, day, dark, wide) => {
      const points = parallelOf(latitude, sun)
      for (const lit of [false, true]) {
        pen.beginPath()
        for (let i = 1; i < points.length; i++) {
          const [a, b] = [points[i - 1], points[i]]
          if (a.depth < 0 || b.depth < 0 || a.lit !== lit) continue
          pen.moveTo(...at(a))
          pen.lineTo(...at(b))
        }
        pen.strokeStyle = lit ? day : dark
        pen.lineWidth = wide * thick
        pen.stroke()
      }
      return points.filter(({ depth }) => depth >= -0.02).sort((a, b) => b.x - a.x)[0]
    }
    for (const latitude of [sun.tilt, 0, -sun.tilt, 90 - sun.tilt, sun.tilt - 90]) circle(latitude, 'rgba(200,214,235,0.26)', 'rgba(200,214,235,0.13)', 0.7)
    const high = circle(sun.latitude, `rgb(${GOLD})`, `rgba(${GOLD},0.4)`, 1.6)
    const home = place && circle(place.latitude, `rgb(${WHITE})`, `rgba(${WHITE},0.35)`, 1.6)
    if (north.depth > 0) axis(north)
    if (south.depth > 0) axis(south)

    const size = Math.max(10, Math.min(13, width / 36))
    pen.font = `${size}px ${CANVAS_FONT}`
    pen.textBaseline = 'middle'
    const write = (text, [left, height], align, color) => {
      pen.textAlign = align
      pen.fillStyle = color
      pen.fillText(text, left, height)
    }
    const dot = (point, color) => {
      pen.beginPath()
      pen.arc(...at(point), 2.4 * thick, 0, 2 * Math.PI)
      pen.fillStyle = color
      pen.fill()
    }
    for (const [pole, name] of [[north, 'N@wind'], [south, 'S@wind']]) write(t(name), at({ x: pole.x * 1.27, y: pole.y * 1.27 }), 'center', `rgb(${WHITE})`)
    if (place) {
      const here = placeOn(sun, place.longitude, place.latitude)
      if (here.depth > 0) dot(here, '#fff')
      const [left, height] = at(home)
      write(place.name.split(',')[0], [left + 9, height], 'left', `rgb(${WHITE})`)
      const [far, level] = at(high)
      if (Math.abs(level - height) > size * 1.3) write(`${Math.abs(sun.latitude).toFixed(1)}°`, [far + 9, level], 'left', `rgb(${GOLD})`)
    }
  }, [sun, place?.name, place?.latitude, place?.longitude, width, tall])

  return <canvas ref={canvas} role="img" aria-label={label} style={{ width, height: tall }} className="block"/>
}

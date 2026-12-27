import { useEffect, useMemo, useRef, useState } from 'react'
import { geoOrthographic, geoPath } from 'd3-geo'
import { feature } from 'topojson-client'
import landAtlas from 'world-atlas/land-50m.json'
import { middleOf, shadowAt, valueAt } from '../utils/eclipseEarth'

const RAD = Math.PI / 180
const LAND = feature(landAtlas, landAtlas.objects.land)

const SEA_COLOR = '#41639c'
const LAND_COLOR = '#b3cbe4'
const PATH_COLOR = 'rgba(4,8,16,0.88)'
const ARROW_COLOR = '#ff4a36'

// Bands of the hidden part of the Sun: from how much on, and how dark.
const SUN_BANDS = [[0, 0.12], [0.1, 0.24], [0.3, 0.36], [0.5, 0.47], [0.75, 0.58], [0.9, 0.68]]
const LABELLED = SUN_BANDS.slice(1).map(([from]) => from)
// The red of the shadowed Moon, where all of the eclipse is seen and where only its beginning or end is.
const MOON_RED = [150, 28, 16]
const [ALL_SEEN, PART_SEEN] = [0.52, 0.22]

const EDGE = 1.5 // pixels left free around the globe

const onSphere = ([longitude, latitude]) => {
  const cos = Math.cos(latitude * RAD)
  return [cos * Math.cos(longitude * RAD), cos * Math.sin(longitude * RAD), Math.sin(latitude * RAD)]
}

// Directions on the globe turned so that `centre` is in front, with north up.
function viewFrom([longitude, latitude]) {
  const [sin, cos] = [Math.sin(latitude * RAD), Math.cos(latitude * RAD)]
  const [east, north] = [Math.sin(longitude * RAD), Math.cos(longitude * RAD)]
  return { right: [-east, north, 0], up: [-sin * north, -sin * east, cos], front: [cos * north, cos * east, sin] }
}

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

function shade(map, layers, view, size, radius) {
  const image = new ImageData(size, size)
  const { right, up, front } = view
  const sun = map.body === 'Sun'
  for (let row = 0; row < size; row++) {
    const y = (size / 2 - row - 0.5) / radius
    for (let column = 0; column < size; column++) {
      const x = (column + 0.5 - size / 2) / radius
      const rest = 1 - x * x - y * y
      if (rest <= 0) continue
      const z = Math.sqrt(rest)
      const latitude = Math.asin(Math.max(-1, Math.min(1, x * right[2] + y * up[2] + z * front[2]))) / RAD
      const longitude = Math.atan2(x * right[1] + y * up[1] + z * front[1], x * right[0] + y * up[0] + z * front[0]) / RAD
      let alpha = 0
      if (valueAt(layers[1], latitude, longitude) <= 0) continue
      if (sun) {
        const hidden = valueAt(layers[0], latitude, longitude)
        for (const [from, dark] of SUN_BANDS) if (hidden >= from) alpha = dark
      } else alpha = valueAt(layers[0], latitude, longitude) > 0 ? ALL_SEEN : PART_SEEN
      const i = 4 * (row * size + column)
      if (!sun) image.data.set(MOON_RED, i)
      image.data[i + 3] = alpha * 255
    }
  }
  return image
}

// The smallest convex outline around points.
function hull(points) {
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1])
  const half = list => {
    const side = []
    for (const point of list) {
      while (side.length > 1) {
        const [a, b] = side.slice(-2)
        if ((b[0] - a[0]) * (point[1] - a[1]) - (b[1] - a[1]) * (point[0] - a[0]) > 0) break
        side.pop()
      }
      side.push(point)
    }
    return side.slice(0, -1)
  }
  return [...half(sorted), ...half(sorted.reverse())]
}

// Where to write the percentages: along one line from the middle of the eclipse outwards, the one
// on which they stand farthest apart.
function labelPlaces(map, layer, path) {
  const start = middleOf(map)
  const { right, up, front } = viewFrom(start)
  let best = { places: [], room: 0 }
  for (let azimuth = 0; azimuth < 360; azimuth += 10) {
    const [aside, ahead] = [Math.sin(azimuth * RAD), Math.cos(azimuth * RAD)]
    const places = []
    const waiting = [...LABELLED]
    for (let away = 1; away <= 72 && waiting.length; away += 0.5) {
      const [sin, cos] = [Math.sin(away * RAD), Math.cos(away * RAD)]
      const [x, y, z] = [0, 1, 2].map(i => front[i] * cos + (right[i] * aside + up[i] * ahead) * sin)
      const place = [Math.atan2(y, x) / RAD, Math.asin(z) / RAD]
      const hidden = valueAt(layer, place[1], place[0])
      while (waiting.length && hidden < waiting.at(-1)) {
        const level = waiting.pop()
        if (away > 1) places.push({ place, away: sin, text: `${level * 100}%` })
      }
    }
    const room = Math.min(...places.map(({ away }, i) => away - (places[i - 1]?.away ?? 0)))
    if (places.length > best.places.length || (places.length === best.places.length && room > best.room)) best = { places, room }
  }
  // The whole Sun is hidden only on the path; the arrow stands on its first half.
  const rest = path.filter(({ centre, part }) => centre && part > map.greatest_at)
  if (map.type === 'total' && rest.length > 8) best.places.push({ place: rest[Math.floor(rest.length / 2)].centre, text: '100%' })
  return best.places
}

/**
 * The Earth with the part of it from which an eclipse is seen. `map` is what the server says, `layers` and `path`
 * are from seenFromEarth() and darkPath(). `place` is marked with a dot: { name, latitude, longitude }.
 * With `detailed` it can be turned, and has percentages and the name of the place.
 */
export default function EclipseGlobe({ map, layers, path, place, instant, size, detailed, label }) {
  const canvas = useRef(null)
  const drag = useRef(null)
  const [centre, setCentre] = useState(() => {
    const [longitude, latitude] = middleOf(map)
    return [longitude, latitude * 0.75]
  })
  const [turning, setTurning] = useState(false)
  const labels = useMemo(() => detailed && map.body === 'Sun' ? labelPlaces(map, layers[0], path) : [], [detailed, map, layers, path])

  useEffect(() => {
    const context = canvas.current.getContext('2d')
    const ratio = window.devicePixelRatio || 1
    const pixels = Math.round(size * ratio)
    if (canvas.current.width !== pixels) canvas.current.width = canvas.current.height = pixels
    context.setTransform(ratio, 0, 0, ratio, 0, 0)
    context.clearRect(0, 0, size, size)
    const middle = size / 2
    const radius = middle - EDGE
    const view = viewFrom(centre)
    const at = point => {
      const p = onSphere(point)
      return { x: middle + radius * dot(p, view.right), y: middle - radius * dot(p, view.up), depth: dot(p, view.front) }
    }
    const circle = () => { context.beginPath(); context.arc(middle, middle, radius, 0, 2 * Math.PI) }

    circle()
    context.fillStyle = SEA_COLOR
    context.fill()
    const projection = geoOrthographic().rotate([-centre[0], -centre[1]]).translate([middle, middle]).scale(radius).clipAngle(90)
    context.beginPath()
    geoPath(projection, context)(LAND)
    context.fillStyle = LAND_COLOR
    context.fill()

    // Coarser while the globe turns, so that it follows the hand.
    const grain = Math.round(turning ? size / 2 : pixels)
    const layer = document.createElement('canvas')
    layer.width = layer.height = grain
    layer.getContext('2d').putImageData(shade(map, layers, view, grain, radius * grain / size), 0, 0)
    context.save()
    circle()
    context.clip()
    context.drawImage(layer, 0, 0, size, size)

    // The path of the dark shadow is all that lies between one place of it and the next.
    context.beginPath()
    for (let i = 1; i < path.length; i++) {
      const points = [...path[i - 1].edge, ...path[i].edge].map(at).filter(({ depth }) => depth > -0.02).map(({ x, y }) => [x, y])
      if (points.length < 3) continue
      hull(points).forEach(([x, y], corner) => corner ? context.lineTo(x, y) : context.moveTo(x, y))
      context.closePath()
    }
    context.fillStyle = PATH_COLOR
    context.fill()
    context.restore()

    // The arrow goes the way of the shadow, and its tip is where the eclipse is greatest.
    const way = path.filter(({ centre: middle, part }) => middle && part <= map.greatest_at).map(({ centre: middle }) => at(middle)).filter(({ depth }) => depth > 0)
    if (way.length > 2) {
      const tip = way.at(-1)
      const length = detailed ? 11 : 7
      const back = way.findLast(({ x, y }) => Math.hypot(x - tip.x, y - tip.y) >= length)
      if (back) {
        context.beginPath()
        way.slice(0, way.indexOf(back) + 1).forEach(({ x, y }, i) => i ? context.lineTo(x, y) : context.moveTo(x, y))
        context.strokeStyle = context.fillStyle = ARROW_COLOR
        context.lineWidth = detailed ? 1.5 : 1
        context.stroke()
        const [dx, dy] = [(tip.x - back.x) * 0.4, (tip.y - back.y) * 0.4]
        context.beginPath()
        context.moveTo(tip.x, tip.y)
        context.lineTo(back.x - dy, back.y + dx)
        context.lineTo(back.x + dy, back.y - dx)
        context.fill()
      }
    }

    // Where the shadow is at the moment of the chart, when that is not the greatest eclipse.
    const shadow = Math.abs(instant - Date.parse(map.greatest_utc)) > 60000 && shadowAt(map, instant)
    const spot = shadow && at(shadow)
    if (spot && spot.depth > 0) {
      context.beginPath()
      context.arc(spot.x, spot.y, detailed ? 5 : 3.5, 0, 2 * Math.PI)
      context.fillStyle = '#000'
      context.fill()
      context.strokeStyle = '#fff'
      context.lineWidth = 1.5
      context.stroke()
    }

    const write = (text, x, y, align) => {
      context.textAlign = align
      context.strokeStyle = 'rgba(8,16,30,0.75)'
      context.lineWidth = 3
      context.lineJoin = 'round'
      context.strokeText(text, x, y)
      context.fillStyle = '#fff'
      context.fillText(text, x, y)
    }
    context.font = '13px ui-sans-serif, system-ui, sans-serif'
    context.textBaseline = 'middle'
    for (const { place: spot, text } of labels) {
      const { x, y, depth } = at(spot)
      if (depth > 0.2) write(text, x, y, 'center')
    }

    const home = place && at([place.longitude, place.latitude])
    if (home && home.depth > 0) {
      context.beginPath()
      context.arc(home.x, home.y, detailed ? 3.5 : 2.5, 0, 2 * Math.PI)
      context.fillStyle = '#fff'
      context.fill()
      context.strokeStyle = 'rgba(8,16,30,0.9)'
      context.lineWidth = 1
      context.stroke()
      if (detailed) {
        const left = home.x > size * 0.7
        write(place.name.split(',')[0], home.x + (left ? -8 : 8), home.y, left ? 'right' : 'left')
      }
    }
  }, [map, layers, path, labels, place?.name, place?.latitude, place?.longitude, instant, size, detailed, centre, turning])

  function turn(right, up) {
    setCentre(([longitude, latitude]) => [(longitude + right + 540) % 360 - 180, Math.max(-90, Math.min(90, latitude + up))])
  }

  const handlers = detailed && {
    onPointerDown: event => {
      event.currentTarget.setPointerCapture(event.pointerId)
      drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY }
      setTurning(true)
    },
    onPointerMove: event => {
      if (drag.current?.id !== event.pointerId) return
      const degrees = 115 / size // a point in the middle stays under the finger
      turn((drag.current.x - event.clientX) * degrees, (event.clientY - drag.current.y) * degrees)
      drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY }
    },
    onLostPointerCapture: () => { drag.current = null; setTurning(false) },
    onKeyDown: event => {
      const step = { ArrowLeft: [-10, 0], ArrowRight: [10, 0], ArrowUp: [0, 10], ArrowDown: [0, -10] }[event.key]
      if (!step) return
      event.preventDefault()
      turn(...step)
    },
    tabIndex: 0,
  }

  return <canvas ref={canvas} role="img" aria-label={label} {...handlers} style={{ width: size, height: size }}
    className={'block mx-auto ' + (detailed ? 'touch-none cursor-grab active:cursor-grabbing outline-none focus-visible:ring-1 ring-slate-500 rounded-full' : '')}/>
}

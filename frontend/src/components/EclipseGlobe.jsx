import { useEffect, useMemo, useRef, useState } from 'react'
import { geoOrthographic, geoPath } from 'd3-geo'
import { feature } from 'topojson-client'
import landAtlas from 'world-atlas/land-50m.json'
import { contour, darknessAt, middleOf, partAt, spotAt, valueAt } from '../utils/eclipseEarth'

const RAD = Math.PI / 180
const LAND = feature(landAtlas, landAtlas.objects.land)

// The lit Earth: by the Sun, or by the eclipsed Moon. The dark side is the same everywhere.
const LOOKS = {
  Sun: { sea: '#1b3047', land: '#3d5670', coast: 'rgba(200,216,235,0.38)', line: '236,205,130' },
  Moon: { sea: '#3a1d1e', land: '#6d3a33', coast: 'rgba(235,200,185,0.36)', line: '240,150,120' },
}
const NIGHT = [3, 7, 13]
const NIGHT_DEPTH = 0.84 // the land can still be made out in the dark
const GOLD = '#ffd36b'

const LABELLED = [0.1, 0.3, 0.5, 0.75, 0.9]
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

function drawDarkness(layer, darkness, view, grain, radius) {
  layer.width = layer.height = grain
  const image = new ImageData(grain, grain)
  const { right, up, front } = view
  for (let row = 0; row < grain; row++) {
    const y = (grain / 2 - row - 0.5) / radius
    for (let column = 0; column < grain; column++) {
      const x = (column + 0.5 - grain / 2) / radius
      // A little more than the globe, so that its edge is covered too.
      const across = x * x + y * y
      if (across > 1.06) continue
      const z = Math.sqrt(Math.max(0, 1 - across))
      const i = 4 * (row * grain + column)
      image.data.set(NIGHT, i)
      image.data[i + 3] = 255 * NIGHT_DEPTH * darkness(
        x * right[0] + y * up[0] + z * front[0], x * right[1] + y * up[1] + z * front[1], x * right[2] + y * up[2] + z * front[2])
    }
  }
  layer.getContext('2d').putImageData(image, 0, 0)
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
function labelPlaces(map, layer) {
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
  return best.places
}

// The lines between the parts of the Earth that see more and less, each with its strength.
function linesOf(map, layers) {
  if (map.body === 'Moon') return [{ pieces: contour(layers[1], 0), strength: 0.4 }, { pieces: contour(layers[0], 0), strength: 0.85 }]
  return [{ pieces: contour(layers[1], 0), strength: 0.28 }, ...LABELLED.map((level, i) => ({ pieces: contour(layers[0], level), strength: 0.36 + i * 0.1 }))]
}

/**
 * The Earth in the light of the moment `instant`, with the part of it from which an eclipse is seen. `map` is what the
 * server says, `layers` and `path` are from seenFromEarth() and darkPath(). `place` is marked with a dot: { name, latitude, longitude }.
 * With `detailed` it can be turned, and has percentages and the name of the place.
 */
export default function EclipseGlobe({ map, layers, path, place, instant, size, detailed, label }) {
  const canvas = useRef(null)
  const still = useRef(null) // what stays the same while time moves: { ground, lines } as canvases
  const drag = useRef(null)
  const [centre, setCentre] = useState(() => {
    const [longitude, latitude] = middleOf(map)
    return [longitude, latitude * 0.75]
  })
  const labels = useMemo(() => detailed && map.body === 'Sun' ? labelPlaces(map, layers[0]) : [], [detailed, map, layers])
  const lines = useMemo(() => linesOf(map, layers), [map, layers])
  const look = LOOKS[map.body]
  const ratio = window.devicePixelRatio || 1
  const middle = size / 2
  const radius = middle - EDGE
  const view = viewFrom(centre)
  const seen = p => ({ x: middle + radius * dot(p, view.right), y: middle - radius * dot(p, view.up), depth: dot(p, view.front) })
  const at = point => seen(onSphere(point))
  const pixels = Math.round(size * ratio)

  function sheet(canvas) {
    if (canvas.width !== pixels) canvas.width = canvas.height = pixels
    const context = canvas.getContext('2d')
    context.setTransform(ratio, 0, 0, ratio, 0, 0)
    context.clearRect(0, 0, size, size)
    return context
  }

  useEffect(() => {
    still.current ||= { ground: document.createElement('canvas'), lines: document.createElement('canvas'), darkness: document.createElement('canvas') }
    const ground = sheet(still.current.ground)
    ground.beginPath()
    ground.arc(middle, middle, radius, 0, 2 * Math.PI)
    ground.fillStyle = look.sea
    ground.fill()
    const projection = geoOrthographic().rotate([-centre[0], -centre[1]]).translate([middle, middle]).scale(radius).clipAngle(90)
    ground.beginPath()
    geoPath(projection, ground)(LAND)
    ground.fillStyle = look.land
    ground.fill()

    const above = sheet(still.current.lines)
    above.beginPath()
    geoPath(projection, above)(LAND)
    above.strokeStyle = look.coast
    above.lineWidth = detailed ? 0.6 : 0.4
    above.stroke()
    above.beginPath()
    above.arc(middle, middle, radius, 0, 2 * Math.PI)
    above.strokeStyle = 'rgba(200,214,235,0.28)'
    above.lineWidth = 0.8
    above.stroke()

    above.lineCap = 'round'
    above.lineWidth = detailed ? 1 : 0.7
    for (const { pieces, strength } of lines) {
      above.beginPath()
      for (const [a, b] of pieces) {
        const [from, to] = [seen(a), seen(b)]
        if (from.depth < 0 || to.depth < 0) continue
        above.moveTo(from.x, from.y)
        above.lineTo(to.x, to.y)
      }
      above.strokeStyle = `rgba(${look.line},${strength})`
      above.stroke()
    }

    // The path of the dark shadow is all that lies between one place of it and the next.
    above.beginPath()
    for (let i = 1; i < path.length; i++) {
      const points = [...path[i - 1].edge, ...path[i].edge].map(at).filter(({ depth }) => depth > 0).map(({ x, y }) => [x, y])
      if (points.length < 3) continue
      hull(points).forEach(([x, y], corner) => corner ? above.lineTo(x, y) : above.moveTo(x, y))
      above.closePath()
    }
    above.fillStyle = 'rgba(255,211,107,0.24)'
    above.fill()

    above.textBaseline = 'middle'
    above.lineJoin = 'round'
    const write = (text, x, y, align, color) => {
      above.textAlign = align
      above.strokeStyle = 'rgba(5,11,20,0.8)'
      above.lineWidth = 3.5
      above.strokeText(text, x, y)
      above.fillStyle = color
      above.fillText(text, x, y)
    }
    above.font = '11px "Share Tech Mono", ui-monospace, monospace'
    for (const { place: spot, text } of labels) {
      const { x, y, depth } = at(spot)
      if (depth > 0.2) write(text, x, y, 'center', `rgb(${look.line})`)
    }
    const home = place && at([place.longitude, place.latitude])
    if (home && home.depth > 0) {
      above.beginPath()
      above.arc(home.x, home.y, detailed ? 3 : 2.2, 0, 2 * Math.PI)
      above.fillStyle = '#fff'
      above.fill()
      above.font = '12px "Share Tech Mono", ui-monospace, monospace'
      const left = home.x > size * 0.7
      if (detailed) write(place.name.split(',')[0], home.x + (left ? -8 : 8), home.y, left ? 'right' : 'left', '#fff')
    }
  }, [map, layers, path, lines, labels, place?.name, place?.latitude, place?.longitude, size, detailed, centre])

  useEffect(() => {
    const context = sheet(canvas.current)
    const part = partAt(map, instant)
    const { ground, lines: above, darkness } = still.current
    context.drawImage(ground, 0, 0, size, size)

    // The light changes softly, so it is worked out coarsely. The globe itself is its outline.
    const grain = Math.round(size / 2)
    drawDarkness(darkness, darknessAt(map, part), view, grain, radius / 2)
    context.save()
    context.beginPath()
    context.arc(middle, middle, radius, 0, 2 * Math.PI)
    context.clip()
    context.drawImage(darkness, 0, 0, size, size)
    context.restore()
    context.drawImage(above, 0, 0, size, size)

    const spot = spotAt(map, part)
    // The middle line of the path glows where the shadow has been, and is faint where it is still to come.
    const middles = path.filter(({ centre }) => centre)
    const now = spot?.centre && { part, centre: spot.centre }
    const way = (points, color, glow) => {
      context.beginPath()
      let on = false
      for (const { centre: point } of points) {
        const { x, y, depth } = at(point)
        if (depth > 0 && on) context.lineTo(x, y)
        else if (depth > 0) context.moveTo(x, y)
        on = depth > 0
      }
      context.save()
      context.strokeStyle = color
      context.lineWidth = detailed ? 1.6 : 1.1
      context.shadowColor = GOLD
      context.shadowBlur = glow * ratio
      context.stroke()
      context.restore()
    }
    way([now, ...middles.filter(point => point.part > part)].filter(Boolean), 'rgba(255,211,107,0.45)', 0)
    way([...middles.filter(point => point.part <= part), now].filter(Boolean), GOLD, detailed ? 9 : 5)

    const edge = spot && spot.edge.map(at).filter(({ depth }) => depth > 0)
    if (edge?.length > 2) {
      context.beginPath()
      hull(edge.map(({ x, y }) => [x, y])).forEach(([x, y], corner) => corner ? context.lineTo(x, y) : context.moveTo(x, y))
      context.closePath()
      context.lineJoin = 'round'
      context.strokeStyle = GOLD
      context.lineWidth = detailed ? 3.5 : 2.5
      context.stroke()
      context.fillStyle = '#000'
      context.strokeStyle = '#000'
      context.lineWidth = 1.2
      context.fill()
      context.stroke()
    }
  })

  function turn(right, up) {
    setCentre(([longitude, latitude]) => [(longitude + right + 540) % 360 - 180, Math.max(-90, Math.min(90, latitude + up))])
  }

  const handlers = detailed && {
    onPointerDown: event => {
      event.currentTarget.setPointerCapture(event.pointerId)
      drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY }
    },
    onPointerMove: event => {
      if (drag.current?.id !== event.pointerId) return
      const degrees = 115 / size // a point in the middle stays under the finger
      turn((drag.current.x - event.clientX) * degrees, (event.clientY - drag.current.y) * degrees)
      drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY }
    },
    onLostPointerCapture: () => { drag.current = null },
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

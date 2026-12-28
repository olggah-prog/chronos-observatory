import { useEffect, useRef, useState } from 'react'
import starsFile from '../data/sky_stars.bin?url'
import { onEcliptic, readStars, skyAt, starsInYear, turn, viewOf } from './realSky'
import { drawOver, firstLook, lookAt, nearTurn } from './skyLines'
import { createPainter, discsOf, lightOf } from './skyPainter'

const HOUR = 3600000
const GLIDE = { large: 160, small: 600 } // ms: how fast the look turns by itself

const calm = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

/**
 * Draws the sky above `place` into the element of `frame`, in every frame of the browser.
 *
 * `scene(passed)` tells what to draw, after that many ms: { instant, day, shift, housesOf, chosen, path, show, brightness, pointed }.
 * `pointed` ({ name, at, chosen }) are to be marked, stars by `at`, their longitude from the equinox and latitude. The picture begins with a look at the chosen one,
 * and a small one then follows it.
 * `day` is from real_sky.py; without one that has the instant, the picture stays as it is.
 * `camera` is a ref with { azimuth, height, field }, and `to`, where it glides. It is filled when the first picture is drawn.
 * `controls`: pixels at the bottom that are covered. A `small` picture has fewer words, is drawn only when something changes, and
 * turns by itself to the side where there is more to see, unless `camera.current.held`.
 * A `bare` one has no lines, symbols and words but the horizon.
 * Returns `painted`, true when it can draw; `broken` ('browser', 'lost' or 'stars'); and the ref `picture` with { view, marks, direction } of the last frame.
 */
export function useSkyPicture({ frame, camera, place, scene, controls, small = false, bare = false }) {
  const [painter, setPainter] = useState(null) // { canvas, over, brush, stars }
  const [broken, setBroken] = useState('')
  const picture = useRef({})
  const latest = useRef(null)
  latest.current = { scene, place }

  useEffect(() => {
    let closed = false
    let brush = null
    const [canvas, over] = ['canvas', 'canvas'].map(tag => document.createElement(tag))
    for (const item of [canvas, over]) item.className = 'absolute inset-0 w-full h-full'
    frame.current.replaceChildren(canvas, over)
    fetch(starsFile).then(response => response.ok ? response.arrayBuffer() : Promise.reject(new Error('Stars not found'))).then(buffer => {
      if (closed) return
      const stars = readStars(buffer)
      try {
        brush = createPainter(canvas, stars)
      } catch (err) {
        console.error(err)
        return setBroken('browser')
      }
      canvas.addEventListener('webglcontextlost', () => { if (!closed) setBroken('lost') })
      setPainter({ canvas, over, brush, stars })
    }).catch(() => { if (!closed) setBroken('stars') })
    return () => {
      closed = true
      brush?.close()
    }
  }, [])

  useEffect(() => {
    if (!painter) return
    const { canvas, over, brush, stars } = painter
    const pen = over.getContext('2d')
    const still = calm()
    let request
    let before = performance.now()
    let starsOf = null
    let places = null
    let drawn = []

    const step = time => {
      request = requestAnimationFrame(step)
      const passed = Math.min(100, time - before)
      before = time
      const { place: here } = latest.current
      const state = latest.current.scene(passed)
      const { day, instant, show } = state
      if (!day || instant < day.start - HOUR || instant > day.start + 26 * HOUR) return // the day is on its way
      const box = frame.current.getBoundingClientRect()
      const ratio = Math.min(2, window.devicePixelRatio || 1)
      const [width, tall] = [Math.round(box.width), Math.round(box.height)]
      if (!width || !tall) return
      const look = camera.current
      if (small && look && !look.to) {
        const needs = [day, instant, here.latitude, here.longitude, state.shift, state.houseSystem, show, state.brightness, ratio, width, tall, look.azimuth, look.height, state.pointed]
        if (needs.every((value, i) => value === drawn[i])) return
        drawn = needs
      }
      if (starsOf !== day) {
        starsOf = day
        places = starsInYear(stars, day.years_from_2000)
        brush.setStars(places)
        brush.setMagnitudes(day.magnitudes)
      }
      for (const item of [canvas, over]) {
        if (item.width !== Math.round(width * ratio) || item.height !== Math.round(tall * ratio)) {
          item.width = Math.round(width * ratio)
          item.height = Math.round(tall * ratio)
        }
      }
      const sky = skyAt(day, instant, here)
      const pointed = (state.pointed || []).map(({ name, at, chosen }) => ({ name, at, chosen, v: at ? onEcliptic(sky.ecliptic, ...at) : sky.bodies[name].direction }))
      const wanted = pointed.find(({ chosen }) => chosen)
      camera.current ||= wanted ? lookAt(wanted.v) : firstLook(sky, here.latitude, width, tall, controls)
      const eye = camera.current
      if (small && !eye.held && wanted) {
        const best = lookAt(wanted.v)
        if (Math.abs(nearTurn(eye.azimuth, best.azimuth)) + Math.abs(best.height - eye.height) + Math.abs(best.field - eye.field) > 0.1) eye.to = best
      } else if (small && !eye.held && !eye.to) {
        const best = firstLook(sky, here.latitude, width, tall, controls)
        // In a lower or higher picture the horizon must be found anew.
        if (best.worthAt(eye.azimuth) < best.worth / 2) eye.to = best
        else if (eye.tall && eye.tall !== tall) eye.to = { ...best, azimuth: eye.azimuth }
      }
      eye.tall = tall
      if (eye.to) {
        const part = still ? 1 : 1 - Math.exp(-passed / (small ? GLIDE.small : GLIDE.large))
        eye.azimuth = (eye.azimuth + nearTurn(eye.azimuth, eye.to.azimuth) * part + 360) % 360
        eye.height += (eye.to.height - eye.height) * part
        eye.field += (eye.to.field - eye.field) * part
        if (Math.abs(nearTurn(eye.azimuth, eye.to.azimuth)) + Math.abs(eye.to.height - eye.height) < 0.05) delete eye.to
      }
      const view = viewOf(eye, width, tall)
      const light = lightOf(sky, show.daylight)
      if (small && light.limit > 0) light.limit = Math.max(0, light.limit - (bare ? 3 : 1.8)) // too many stars would hide the planets
      const discs = discsOf(view, sky, bare ? 4 : small ? 7 : 12) // pixels: the Sun and Moon are not drawn smaller
      brush.paint({ view, sky, discs, light, daylight: show.daylight, ratio, field: eye.field, time: still || small ? 0 : time / 1000 % 1000 })
      pen.setTransform(ratio, 0, 0, ratio, 0, 0)
      const direction = index => turn(sky.stars, [places[index * 3], places[index * 3 + 1], places[index * 3 + 2]])
      const marks = drawOver(pen, {
        view, sky, discs, light, stars: { direction, magnitudes: stars.magnitudes }, pointed, shift: state.shift, show, small, bare,
        houses: show.houses ? state.housesOf(sky, state.shift) : null, chosen: state.chosen?.star === undefined ? state.chosen?.name : null,
        path: state.path, brightness: state.brightness, field: eye.field,
      })
      picture.current = { view, marks, direction }
    }
    request = requestAnimationFrame(step)
    return () => cancelAnimationFrame(request)
  }, [painter])

  return { painted: Boolean(painter), broken, picture }
}

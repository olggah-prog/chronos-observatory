import { useEffect, useState } from 'react'
import starsFile from '../data/sky_stars.bin?url'
import { readStars } from '../utils/realSky'

let loaded = null

/** The catalogue of stars, null until it is there. A picture without it still has what it draws by itself. */
export function useStars() {
  const [stars, setStars] = useState(null)
  useEffect(() => {
    let isOver = false
    loaded ??= fetch(starsFile).then(response => response.ok ? response.arrayBuffer() : Promise.reject(new Error('Stars not found'))).then(readStars)
    loaded.then(found => { if (!isOver) setStars(found) }, () => { loaded = null })
    return () => { isOver = true }
  }, [])
  return stars
}

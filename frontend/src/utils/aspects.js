import { brightAspect } from './brightness'

// In the order in which lists and menus show them.
export const MAJOR_ASPECTS = ['conjunction', 'opposition', 'trine', 'sextile', 'square']
export const MINOR_ASPECTS = ['semisextile', 'semisquare', 'quintile', 'sesquiquadrate', 'biquintile', 'quincunx']
export const ASPECT_TYPES = [...MAJOR_ASPECTS, ...MINOR_ASPECTS]

// Whether an aspect is close enough to stand out in the list: its orb is 0 point something. When the list
// has only such ones, because the chosen `widest` orb is 1°, it is 0.0 something.
export const isClose = ({ orb }, widest) => Number(orb.toFixed(2)) < (widest && widest <= 1 ? 0.1 : 1)

const ASPECT_COLORS = {
  conjunction: '#d8453f',
  opposition: 'rgba(190,120,125,0.72)',
  trine: 'rgba(105,165,190,0.68)',
  square: 'rgba(190,130,105,0.68)',
  sextile: 'rgba(125,165,145,0.62)',
  semisextile: '#7fb08a',
  semisquare: '#cf9255',
  quintile: '#d1be62',
  sesquiquadrate: '#c46f7c',
  biquintile: '#6fb6c4',
  quincunx: '#a18bd6',
}

export function aspectColor(type, brightness) {
  return brightAspect(type, ASPECT_COLORS[type] || 'rgba(180,190,205,0.3)', brightness)
}

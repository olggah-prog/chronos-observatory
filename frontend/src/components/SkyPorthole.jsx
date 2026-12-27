import { useEffect, useRef, useState } from 'react'
import { useDaysOf } from '../hooks/useDaysOf'
import { useSkyPicture } from '../utils/skyPicture'

const SHOW = { figures: false, zodiac: false, houses: false, daylight: true }
const REST = 400 // ms: the sky is asked for only when the chart has come to rest

function useRested(value) {
  const [rested, setRested] = useState(value)
  useEffect(() => {
    const timer = setTimeout(() => setRested(value), REST)
    return () => clearTimeout(timer)
  }, [value])
  return rested
}

function Glimpse({ instant, place, clock, brightness, load }) {
  const frame = useRef(null)
  const camera = useRef(null)
  const at = useRested(instant)
  const { dayOf } = useDaysOf(load, at, clock)
  useSkyPicture({ frame, camera, place, controls: 20, small: true, bare: true, scene: () => ({ instant: at, day: dayOf(at), shift: 0, show: SHOW, brightness }) })
  return <span ref={frame} className="absolute inset-0"/>
}

/**
 * The button of Real Sky: a round golden window beside the wheel, through which the sky of the chart is seen.
 * `sky` is as in RealSkyWindow; `pressed` says whether the small sky is open, if this button opens that one.
 */
export default function SkyPorthole({ sky, pressed, title, disabled, onClick }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} aria-pressed={pressed} title={title} className="group flex flex-col items-center gap-1.5 sm:gap-2 text-[#ffd36b] hover:text-[#ffe3a0]">
      <span className="relative block w-11 h-11 sm:w-[84px] sm:h-[84px] rounded-full overflow-hidden bg-[#03070d] border border-[#ffd36b]/70 transition-shadow group-hover:shadow-[0_0_14px_rgba(255,211,107,0.35)] group-aria-pressed:border-[#ffd36b] group-aria-pressed:shadow-[0_0_0_3px_rgba(255,211,107,0.22)]">
        <Glimpse {...sky}/>
      </span>
      <span className="text-[9px] sm:text-[11px] tracking-[0.12em] uppercase whitespace-nowrap">Real Sky</span>
    </button>
  )
}

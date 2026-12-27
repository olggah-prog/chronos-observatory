import { Suspense, lazy, useState } from 'react'

// The stars and the drawing of the sky are loaded only when the window is opened.
const RealSkyWindow = lazy(() => import('./RealSkyWindow'))

/** A button that opens the sky as it is seen from the place of the chart. The properties are those of RealSkyWindow. */
export default function RealSky({ disabled, ...sky }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" disabled={disabled} onClick={() => setOpen(true)} title="See the sky as it is above this place"
        className="py-1.5 text-[11px] tracking-[0.12em] uppercase whitespace-nowrap text-[#ffd36b] hover:text-[#ffe3a0] disabled:opacity-40">Real Sky</button>
      {open && <Suspense fallback={null}><RealSkyWindow {...sky} onClose={() => setOpen(false)}/></Suspense>}
    </>
  )
}

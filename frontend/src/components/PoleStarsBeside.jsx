import { useWidth } from '../hooks/useWidth'
import { yearName } from '../utils/calendar'
import { nearestStar } from '../utils/poleStars'
import BesideWindow from './BesideWindow'
import PoleMap from './PoleMap'
import { Readings } from './PoleStarsWindow'
import { t } from '../i18n'

/** The pole star in the `year` of the chart, in the small window. `onOpen(egypt)` opens the large one, with true at the age of the first pyramids. */
export default function PoleStarsBeside({ year, onOpen, onHide }) {
  const [box, width] = useWidth()
  const { name, isPole } = nearestStar(year)
  return (
    <BesideWindow title="Pole stars" more="Open the large picture" onOpen={() => onOpen(false)} onHide={onHide}>
      <button ref={box} type="button" onClick={() => onOpen(false)} title="Open the large picture" className="block w-full max-w-[21rem] mx-auto aspect-square hover:brightness-110">
        {width > 0 && <PoleMap small year={year} size={width} label={t`The northern sky with the way of its pole, ${yearName(year)}`}/>}
      </button>
      <p className="mt-3 mb-1.5 text-center text-[12px] text-slate-100">{yearName(year)} · {isPole ? name : 'No pole star'}</p>
      <Readings year={year}/>
      <div className="mt-2 text-center"><button type="button" onClick={() => onOpen(true)} className="py-1 text-[11px] text-slate-200 underline underline-offset-2 hover:text-white">Thuban, Sirius and Egypt</button></div>
    </BesideWindow>
  )
}

import { useSize } from '../hooks/useSize'
import { yearName } from '../utils/calendar'
import { nearestStar } from '../utils/poleStars'
import BesideWindow, { PICTURE } from './BesideWindow'
import PoleMap from './PoleMap'
import { Readings } from './PoleStarsWindow'
import { t } from '../i18n'

/** The pole star in the `year` of the chart, in the small window. `onOpen(egypt)` opens the large one, with true at the age of the first pyramids. */
export default function PoleStarsBeside({ year, onOpen, onHide }) {
  const [box, width, height] = useSize()
  const { name, isPole } = nearestStar(year)
  return (
    <BesideWindow inRow title="Pole stars" more="Open the large picture" onOpen={() => onOpen(false)} onHide={onHide}
      also={<button type="button" onClick={() => onOpen(true)} className="py-1 text-[11px] text-slate-200 underline underline-offset-2 hover:text-white">Thuban, Sirius and Egypt</button>}>
      <button ref={box} type="button" onClick={() => onOpen(false)} title="Open the large picture" className={'block w-full max-w-[21rem] mx-auto aspect-square hover:brightness-110 ' + PICTURE}>
        <span className="absolute inset-0 flex justify-center">{width > 0 && <PoleMap small year={year} size={Math.min(width, height)} label={t`The northern sky with the way of its pole, ${yearName(year)}`}/>}</span>
      </button>
      <p className="mt-3 mb-1.5 text-center text-[12px] text-slate-100">{yearName(year)} · {isPole ? name : 'No pole star'}</p>
      <Readings year={year}/>
    </BesideWindow>
  )
}

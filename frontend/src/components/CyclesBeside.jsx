import BesideWindow, { PICTURE } from './BesideWindow'
import CycleList from './CycleList'

/** The cycles in the small window beside the wheel. What else it is given goes to CycleList. */
export default function CyclesBeside({ onHide, ...list }) {
  return (
    <BesideWindow title="Cycles" onHide={onHide}>
      <CycleList {...list} className={PICTURE + 'overflow-y-auto'}/>
    </BesideWindow>
  )
}

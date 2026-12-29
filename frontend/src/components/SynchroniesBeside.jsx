import BesideWindow, { PICTURE } from './BesideWindow'
import Synchronies from './Synchronies'
import { t } from '../i18n'

/** The synchronies in the small window beside the wheel. `date` is that of the chart. What else it is given goes to Synchronies. */
export default function SynchroniesBeside({ date, onOpen, onHide, ...rest }) {
  return (
    <BesideWindow title={t`Synchronies · ${date}`} label="Synchronies" more="Open large" onOpen={onOpen} onHide={onHide}>
      <Synchronies {...rest} className={PICTURE + 'overflow-y-auto pe-1'}/>
    </BesideWindow>
  )
}

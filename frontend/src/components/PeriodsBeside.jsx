import BesideWindow, { PICTURE } from './BesideWindow'
import LifePeriods from './LifePeriods'
import { t } from '../i18n'

/** The life periods in the small window beside the wheel. `name` is whose they are. What else it is given goes to LifePeriods. */
export default function PeriodsBeside({ name, onOpen, onHide, ...rest }) {
  return (
    <BesideWindow title={name ? t`Life periods · ${name}` : 'Life periods'} label="Life periods" more="Open large" onOpen={onOpen} onHide={onHide}>
      <LifePeriods {...rest} span={4} className={PICTURE + 'overflow-y-auto'}/>
    </BesideWindow>
  )
}

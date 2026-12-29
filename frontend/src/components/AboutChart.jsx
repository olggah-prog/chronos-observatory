import BesideWindow from './BesideWindow'
import HistoryInfo from './HistoryInfo'
import PersonInfo from './PersonInfo'
import PictureWindow from './PictureWindow'

/**
 * Tells about the person or event whose chart is on the wheel: in the small window beside it, or `large` over the page where there is no room beside.
 * `record` is from findPerson() or findEvent() in CosmogramPage. `onOpenList` opens the list of all in the same window; without it a link leads to their page.
 * The rest goes to PersonInfo and HistoryInfo.
 */
export default function AboutChart({ record, large, brightness, onOpenList, onHide, ...rest }) {
  const { event, person } = record
  const title = event ? 'Which event it is' : 'Whose chart it is'
  const list = event ? { more: 'All events', href: '/events' } : { more: 'All people', href: '/people' }
  const info = event ? <HistoryInfo event={event} {...rest}/> : <PersonInfo person={person} {...rest}/>
  if (!large) return <BesideWindow title={title} more={list.more} href={onOpenList ? undefined : list.href} onOpen={onOpenList} onHide={onHide}>{info}</BesideWindow>
  return (
    <PictureWindow title={title} label={title} room={0} brightness={brightness} onClose={onHide}>
      {() => <div className="max-h-[70vh] overflow-y-auto">
        {info}
        <a href={list.href} className="inline-block mt-3 py-1 text-[11px] text-slate-400 underline underline-offset-2 hover:text-slate-100">{list.more}</a>
      </div>}
    </PictureWindow>
  )
}

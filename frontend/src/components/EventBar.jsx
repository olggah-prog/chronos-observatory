import CometPassages from './CometPassages'
import Dropdown from './Dropdown'
import EclipseList from './EclipseList'
import ParanList from './ParanList'
import RisingList from './RisingList'

// A word between two small arrows, to the previous and the next event of that kind.
// Instead of the word there can be a drop-down list, as `children`.
function EventJump({ label, what, disabled, onJump, children }) {
  return (
    <div role="group" aria-label={label} className="flex items-center text-slate-300">
      {[-1, 1].map(direction => {
        const name = `${direction < 0 ? 'Previous' : 'Next'} ${what}`
        return (
          <button key={direction} type="button" disabled={disabled} onClick={() => onJump(direction)} aria-label={name} title={name}
            className={'px-1.5 py-1.5 hover:text-slate-100 disabled:opacity-40 ' + (direction < 0 ? 'order-first' : 'order-last')}>
            <svg viewBox="0 0 12 20" aria-hidden="true" className="w-1.5 h-2.5">
              <path d={direction < 0 ? 'M10 2L2 10l8 8' : 'M2 2l8 8-8 8'} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
          </button>
        )
      })}
      {children || <span className="text-[11px] tracking-[0.12em] uppercase text-slate-100">{label}</span>}
    </div>
  )
}

/**
 * Goes to eclipses, comets, solstices and equinoxes, which are short enough to be stepped over on the timeline.
 * `instant` is where the chart stands, by the clock of `place`.
 * `onEvent(kind, direction)` goes to the nearest 'eclipse', 'season' (a solstice or equinox) or 'comet' (nearest to the Sun).
 * `loadComets` and `onPickComet` are for the list of comets, see CometPassages.
 * `loadEclipses` and `onPickEclipse` are for the list of eclipses, see EclipseList.
 * `loadParans`, `onPickParan`, `loadRisings` and `onPickRising` are for the lists of what happens on the horizon;
 * without a known place, `horizon` is false and they are not there. `children` stand at the end.
 */
export default function EventBar({ instant, place, disabled, searching, onEvent, loadEclipses, onPickEclipse, loadComets, onPickComet, horizon, stars, loadParans, onPickParan, loadRisings, onPickRising, brightness, children }) {
  const busy = disabled || searching
  return (
    <div role="group" aria-label="Events in the sky" className="relative sm:static flex flex-wrap items-center gap-x-1.5">
      <EventJump label="Eclipse" what="eclipse" disabled={busy} onJump={direction => onEvent('eclipse', direction)}>
        <Dropdown center id="eclipse-panel" text="Eclipse" buttonLabel="Choose an eclipse by year" panelLabel="Eclipses of a year" panelClass="w-[19rem]" disabled={disabled}>
          {close => <EclipseList instant={instant} place={place} brightness={brightness} disabled={disabled} load={loadEclipses}
            onPick={eclipse => { close(); onPickEclipse(eclipse) }}/>}
        </Dropdown>
      </EventJump>
      <EventJump label="Comet" what="passage of a comet by the Sun" disabled={busy} onJump={direction => onEvent('comet', direction)}>
        <Dropdown center id="comet-passages" text="Comet" buttonLabel="Choose a comet" panelLabel="Comets by the Sun" panelClass="w-[19rem]" disabled={disabled}>
          {close => <CometPassages instant={instant} brightness={brightness} disabled={disabled} load={loadComets}
            onPick={(comet, passage) => { close(); onPickComet(comet, passage) }}/>}
        </Dropdown>
      </EventJump>
      <EventJump label="Season" what="solstice or equinox" disabled={busy} onJump={direction => onEvent('season', direction)}/>
      {horizon && <>
        <Dropdown center id="paran-panel" text="Parans" buttonLabel="Parans of a day" panelLabel="Parans of a day" panelClass="w-[22.5rem] max-w-[calc(100vw-3.5rem)]" disabled={disabled}>
          {close => <ParanList instant={instant} place={place} stars={stars} brightness={brightness} disabled={disabled} load={loadParans}
            onPick={paran => { close(); onPickParan(paran) }}/>}
        </Dropdown>
        <Dropdown center id="rising-panel" text="Heliacal" buttonLabel="Heliacal and acronychal risings and settings" panelLabel="Heliacal and acronychal risings and settings of a year" panelClass="w-[19rem]" disabled={disabled}>
          {close => <RisingList instant={instant} place={place} stars={stars} brightness={brightness} disabled={disabled} load={loadRisings}
            onPick={rising => { close(); onPickRising(rising) }}/>}
        </Dropdown>
      </>}
      {children}
    </div>
  )
}

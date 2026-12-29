import Dropdown from './Dropdown'
import EclipseList from './EclipseList'
import EventJump from './EventJump'
import ParanList from './ParanList'
import RisingList from './RisingList'
import { useSheet } from './Sheet'

/**
 * Goes to eclipses, solstices and equinoxes, which are short enough to be stepped over on the timeline.
 * Comets have their own menu, see CometControls.
 * `instant` is where the chart stands, by the clock of `place`.
 * `onEvent(kind, direction)` goes to the nearest 'eclipse' or 'season' (a solstice or equinox).
 * `onSeason()` shows the picture of solstices and equinoxes, and `seasonShown` says that it is there.
 * `loadEclipses` and `onPickEclipse` are for the list of eclipses, see EclipseList.
 * `loadParans`, `onPickParan`, `loadRisings` and `onPickRising` are for the lists of what happens on the horizon;
 * without a known place, `horizon` is false and they are not there. `first` stands before everything else, and `children` at the end.
 */
export default function EventBar({ instant, place, disabled, searching, onEvent, onSeason, seasonShown, loadEclipses, onPickEclipse, horizon, stars, loadParans, onPickParan, loadRisings, onPickRising, brightness, first, children }) {
  const sheet = useSheet()
  const busy = disabled || searching
  return (
    <div role="group" aria-label="Events in the sky" className={sheet ? 'sheet-list' : 'divided relative sm:static flex flex-wrap items-center gap-x-[5px] -ms-1.5 sm:ms-0 sm:gap-x-5'}>
      {first}
      <EventJump label="Eclipses" what="eclipse" disabled={busy} onJump={direction => onEvent('eclipse', direction)}>
        <Dropdown center id="eclipse-panel" text="Eclipses" buttonLabel="Choose an eclipse by year" panelLabel="Eclipses of a year" panelClass="w-[19rem]" disabled={disabled}>
          {close => <EclipseList instant={instant} place={place} brightness={brightness} disabled={disabled} load={loadEclipses}
            onPick={eclipse => { close(); onPickEclipse(eclipse) }}/>}
        </Dropdown>
      </EventJump>
      <EventJump label="Season" what="solstice or equinox" disabled={busy} onJump={direction => onEvent('season', direction)}>
        <button type="button" disabled={disabled} aria-pressed={seasonShown} onClick={onSeason} title="How the Sun lights the Earth on this day, at a solstice and at an equinox"
          className={'tracking-[0.12em] uppercase text-slate-100 hover:text-white hover:underline aria-pressed:text-white aria-pressed:underline underline-offset-4 disabled:opacity-40 ' + (sheet ? 'flex-1 min-h-11 text-start text-[12px]' : 'py-1.5 text-[11px]')}>Season</button>
      </EventJump>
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

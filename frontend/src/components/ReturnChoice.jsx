import { RETURNS } from '../utils/returns'
import Dropdown from './Dropdown'
import EventJump from './EventJump'
import ReturnList from './ReturnList'
import { useSheet } from './Sheet'

/**
 * Goes from one return of a planet to the next, or to one chosen in a list. It stands at the top left of the wheel.
 * `body` is the planet, one of RETURNS; `onJump(direction)` goes to the nearest return, and the rest is for ReturnList.
 */
export default function ReturnChoice({ body, searching, disabled, onJump, onPick, ...list }) {
  const { name } = RETURNS[body]
  return (
    <div className={useSheet() ? '' : '-ms-1.5 flex'}>
      <EventJump label={name} what="return" disabled={disabled || searching} onJump={onJump}>
        <Dropdown atLeft id="return-panel" text={name} buttonLabel="Choose a return of Saturn, the Sun or the Moon" panelLabel="Returns to the birth chart" panelClass="w-[19rem]" disabled={disabled}>
          {close => <ReturnList body={body} disabled={disabled} {...list} onPick={found => { close(); onPick(found) }}/>}
        </Dropdown>
      </EventJump>
    </div>
  )
}

import { createContext, useContext } from 'react'
import { neutralPart } from '../utils/brightness'

const PaneContext = createContext(null)

/** What a window needs to know when it stands in a pane: { onChoose, onSwap }; null beside the wheel on a computer. */
export const usePane = () => useContext(PaneContext)

/** One of the views on a phone's screen; `where` is 'whole', 'top', 'bottom', or null when it is not seen, and then only its large window can be. See usePanes(). */
export default function Pane({ where, wheel, brightness, onChoose, onSwap, children }) {
  return (
    <div data-pane={where || undefined} style={where && !wheel ? neutralPart(brightness) : undefined}
      className={!where ? wheel ? 'hidden' : 'contents' : `min-h-0 min-w-0 ${where === 'bottom' ? 'order-2 border-t border-white/10' : 'order-1'} ${wheel ? 'basis-0 grow-[1.35]' : 'basis-0 grow'}`}>
      <PaneContext.Provider value={{ onChoose: () => onChoose(where), onSwap: where === 'whole' ? null : onSwap }}>{children}</PaneContext.Provider>
    </div>
  )
}

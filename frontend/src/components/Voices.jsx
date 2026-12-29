import { useState } from 'react'
import { keepVoice, keptVoice, voicesOf } from '../utils/voices'

/** What single authors wrote about the selected planet, aspect or angle. One is read at a time, and the choice stays for whatever is selected next. */
export default function Voices({ selected, isCouple }) {
  const [chosen, setChosen] = useState(keptVoice)
  const voices = voicesOf(selected, isCouple)
  if (!voices.length) return null
  const voice = voices.find(({ id }) => id === chosen)

  function choose(id) {
    const next = id === chosen ? null : id
    setChosen(next)
    keepVoice(next)
  }

  return (
    <div data-voices className="mt-4 pt-3 border-t border-white/10 text-[11px] leading-relaxed">
      <div className="text-[9px] tracking-[0.2em] text-slate-500 uppercase">Through the eyes of</div>
      <div role="group" aria-label="Through the eyes of" className="mt-1 flex flex-wrap gap-x-3">
        {voices.map(({ id, name }) => (
          <button key={id} type="button" aria-pressed={id === voice?.id} onClick={() => choose(id)}
            className={'py-1 underline-offset-4 ' + (id === voice?.id ? 'text-slate-100 underline' : 'text-slate-400 hover:text-slate-100')}>{name}</button>
        ))}
      </div>
      {voice && (
        <div data-voice={voice.id} className="mt-1.5">
          <p className="text-slate-200">{voice.text}</p>
          {voice.note && <p className="mt-1 text-slate-400">{voice.note}</p>}
          <p className="mt-1.5 text-[10px] text-slate-500">
            <span className="inline-block first-letter:uppercase">{voice.who}</span>. {voice.url
              ? <a href={voice.url} target="_blank" rel="noreferrer" className="underline underline-offset-2 decoration-slate-600 hover:text-white"><bdi>{voice.work}</bdi></a> : <bdi>{voice.work}</bdi>}. <span>{voice.isTested ? 'Told in our own words.' : 'Told in our own words; tradition, not proven fact.'}</span>
          </p>
        </div>
      )}
    </div>
  )
}

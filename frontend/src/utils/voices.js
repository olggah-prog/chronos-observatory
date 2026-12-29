import { VOICES } from '../data/voices'
import { movingAngle } from './directions'
import { plainName } from './transits'

const KEY = 'chronos.voice'

const find = (voice, { kind, body, name, type, planet1, planet2 }, isCouple) => {
  if (kind === 'body') return voice.body?.[body.name]
  if (kind === 'angle') return movingAngle(name) ? undefined : voice.angle?.[name]
  if (kind !== 'aspect') return undefined
  const two = [planet1, planet2].map(plainName).sort().join('-')
  return (isCouple ? type === 'conjunction' && voice.couple?.[two] : voice.pair?.[two]) || voice.aspect?.[type]
}

/** The authors who wrote about what is selected (see findSelected): { id, name, who, text, work, note, url, isTested, theory }. `isCouple` is true in a synastry. */
export function voicesOf(selected, isCouple) {
  return VOICES.flatMap(voice => {
    const found = find(voice, selected, isCouple)
    if (!found) return []
    const [text, work, note] = found
    const ownWork = selected.kind === 'aspect' && voice.aspectWork
    return { id: voice.id, name: voice.name, who: voice.who, text, note, theory: selected.kind === 'body' ? voice.theory : undefined, isTested: Boolean(voice.isTested || note), work: work || ownWork || voice.work, url: ownWork ? undefined : voice.url }
  })
}

export function keptVoice() {
  try {
    return localStorage.getItem(KEY)
  } catch {
    return null
  }
}

export function keepVoice(id) {
  try {
    if (id) localStorage.setItem(KEY, id)
    else localStorage.removeItem(KEY)
  } catch {
    // Storage is turned off.
  }
}

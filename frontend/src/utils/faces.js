// The 36 decans as parts of the zodiac, three of 10° in each sign. The Egyptian stars of the hours (see decans.js) were joined
// to the signs in the time of the Ptolemies, and passed into Greek astrology under their Egyptian names.
//
// Names: Hephaistio of Thebes, Apotelesmatics I.1 (5th century), after the ZODIAC Glossary (M. Zellmann-Rohrer), and
// for Aquarius and Pisces after the translation of R. Schmidt (1994). Long marks over the vowels are left out.
// Chontare is there three times.

import { mansionKey } from './highlight'
import { ZODIAC_META } from './planets'

const NAMES = [
  'Chontare', 'Chontachre', 'Siket',
  'Choou', 'Ero', 'Rhombromare',
  'Thosolk', 'Ouare', 'Phouori',
  'Sothis', 'Sit', 'Chnoumis',
  'Charchnoumis', 'Epe', 'Phoupe',
  'Tom', 'Ouestebkot', 'Aphoso',
  'Souchoe', 'Ptechout', 'Chontare',
  'Stochnene', 'Sesme', 'Sisieme',
  'Rheouo', 'Sesme', 'Komme',
  'Smat', 'Sro', 'Isro',
  'Ptiau', 'Aue', 'Ptebuou',
  'Biou', 'Chontare', 'Ptibiou',
]

// Three letters stand on the wheel; these are not the first three, which other decans have too.
const SHORT = { Chontare: 'Cht', Chontachre: 'Chc', Phoupe: 'Php', Ptiau: 'Pta', Ptebuou: 'Ptb' }

// The planets as faces of the decans, in the order of their distance as the Greeks saw it, from Mars in Aries.
const FACES = ['Mars', 'Sun', 'Venus', 'Mercury', 'Moon', 'Saturn', 'Jupiter']

/** The ring of the decans, made as those of shownMansions(). */
export const DECAN_RING = {
  culture: 'egyptian',
  parts: NAMES.map((name, i) => ({
    key: mansionKey('egyptian', i + 1), culture: 'egyptian', number: i + 1, name, short: SHORT[name] || name.slice(0, 3),
    longitude: i * 10, span: 10, sign: ZODIAC_META[Math.floor(i / 3)].name, inSign: i % 3 + 1, face: FACES[i % 7],
  })),
}

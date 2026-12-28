// General facts for the card of the selected item. What a chart says at its moment is not here.

// `ly` is the distance in light years and `spectrum` the spectral class, both from data/hyg.csv, except that
// Capella and Dabih, which are close pairs, have the class of their brighter star; for the two
// clusters the distance is from NASA's pages about them. `name` is what the name means, from Wikipedia's lists of
// star names. `ptolemy` is what Ptolemy likened the star, or the part of the constellation it is in, to:
// Tetrabiblos I.9, translated by F. E. Robbins. It is missing where the star cannot be told for sure.
export const STAR_FACTS = {
  Achernar: { constellation: 'Eridanus', ly: 139, spectrum: 'B', name: 'river’s end', ptolemy: 'Jupiter' },
  Acrab: { constellation: 'Scorpius', ly: 404, spectrum: 'B', name: 'the scorpion', ptolemy: 'Mars, partly Saturn' },
  Aldebaran: { constellation: 'Taurus', ly: 67, spectrum: 'K', name: 'the follower (of the Pleiades)', ptolemy: 'Mars' },
  Algenib: { constellation: 'Pegasus', ly: 392, spectrum: 'B', name: 'the flank', ptolemy: 'Mars and Mercury' },
  Algol: { constellation: 'Perseus', ly: 90, spectrum: 'B', name: 'head of the ghoul', ptolemy: 'Jupiter and Saturn' },
  Algorab: { constellation: 'Corvus', ly: 87, spectrum: 'B', name: 'the crow', ptolemy: 'Mars and Saturn' },
  Alkaid: { constellation: 'Ursa Major', ly: 104, spectrum: 'B', name: 'the leader (of the mourning maidens)', ptolemy: 'Mars' },
  Altair: { constellation: 'Aquila', ly: 17, spectrum: 'A', name: 'the flying eagle', ptolemy: 'Mars and Jupiter' },
  Antares: { constellation: 'Scorpius', ly: 554, spectrum: 'M', name: 'rival of Mars', ptolemy: 'Mars, partly Jupiter' },
  Arcturus: { constellation: 'Boötes', ly: 37, spectrum: 'K', name: 'guardian of the bear', ptolemy: 'Jupiter and Mars' },
  Beehive: { constellation: 'Cancer', ly: 600, cluster: 'Open cluster of about 1,000 stars', ptolemy: 'Mars and the Moon' },
  Betelgeuse: { constellation: 'Orion', ly: 498, spectrum: 'M', name: 'hand of the central one', ptolemy: 'Mars and Mercury' },
  Canopus: { constellation: 'Carina', ly: 309, spectrum: 'F', name: 'a pilot in Greek myth', ptolemy: 'Saturn and Jupiter' },
  Capella: { constellation: 'Auriga', ly: 43, spectrum: 'G', name: 'little goat', ptolemy: 'Mars and Mercury' },
  Castor: { constellation: 'Gemini', ly: 51, spectrum: 'A', name: 'one of the twins in Greek myth', ptolemy: 'Mercury' },
  Dabih: { constellation: 'Capricornus', ly: 327, spectrum: 'K', name: 'lucky star of the slaughterer', ptolemy: 'Venus, partly Mars' },
  Deneb: { constellation: 'Cygnus', ly: 1412, spectrum: 'A', name: 'tail of the hen', ptolemy: 'Venus and Mercury' },
  'Deneb Algedi': { constellation: 'Capricornus', ly: 39, spectrum: 'A', name: 'tail of the goat', ptolemy: 'Saturn and Jupiter' },
  Denebola: { constellation: 'Leo', ly: 36, spectrum: 'A', name: 'tail of the lion', ptolemy: 'Saturn and Venus' },
  Fomalhaut: { constellation: 'Piscis Austrinus', ly: 25, spectrum: 'A', name: 'mouth of the fish', ptolemy: 'Venus and Mercury' },
  Hamal: { constellation: 'Aries', ly: 66, spectrum: 'K', name: 'the ram', ptolemy: 'Mars and Saturn' },
  Markab: { constellation: 'Pegasus', ly: 133, spectrum: 'B', name: 'the saddle', ptolemy: 'Mars and Mercury' },
  Mirach: { constellation: 'Andromeda', ly: 197, spectrum: 'M', name: 'the loins', ptolemy: 'Venus' },
  Nunki: { constellation: 'Sagittarius', ly: 228, spectrum: 'B' },
  Pleiades: { constellation: 'Taurus', ly: 440, cluster: 'Open cluster of about 1,000 stars', name: 'the seven sisters in Greek myth', ptolemy: 'the Moon and Jupiter' },
  Pollux: { constellation: 'Gemini', ly: 34, spectrum: 'K', name: 'one of the twins in Greek myth', ptolemy: 'Mars' },
  Procyon: { constellation: 'Canis Minor', ly: 11, spectrum: 'F', name: 'before the dog (Sirius)', ptolemy: 'Mercury, partly Mars' },
  Regulus: { constellation: 'Leo', ly: 79, spectrum: 'B', name: 'little king', ptolemy: 'Mars and Jupiter' },
  Rigel: { constellation: 'Orion', ly: 863, spectrum: 'B', name: 'foot of the giant', ptolemy: 'Jupiter and Saturn' },
  Sargas: { constellation: 'Scorpius', ly: 300, spectrum: 'F', ptolemy: 'Saturn, partly Venus' },
  Scheat: { constellation: 'Pegasus', ly: 196, spectrum: 'M', name: 'the shoulder', ptolemy: 'Mars and Mercury' },
  Shaula: { constellation: 'Scorpius', ly: 571, spectrum: 'B', name: 'the raised tail', ptolemy: 'Mercury and Mars' },
  Sirius: { constellation: 'Canis Major', ly: 8.6, spectrum: 'A', name: 'the scorcher', ptolemy: 'Jupiter, partly Mars' },
  Spica: { constellation: 'Virgo', ly: 250, spectrum: 'B', name: 'ear of grain', ptolemy: 'Venus, partly Mars' },
  Vega: { constellation: 'Lyra', ly: 25, spectrum: 'A', name: 'the falling eagle', ptolemy: 'Venus and Mercury' },
  Vindemiatrix: { constellation: 'Virgo', ly: 110, spectrum: 'G', name: 'the grape gatherer', ptolemy: 'Saturn and Mercury' },
  Zubenelgenubi: { constellation: 'Libra', ly: 76, spectrum: 'A', name: 'southern claw (of the scorpion)', ptolemy: 'Jupiter and Mercury' },
  Zubeneshamali: { constellation: 'Libra', ly: 185, spectrum: 'B', name: 'northern claw (of the scorpion)', ptolemy: 'Jupiter and Mercury' },
}

// The stars that are shown only when they are chosen, by constellation. Mebsuta has its usual class, G, as data/hyg.csv
// has a wrong one, and no distance to Polis. Ptolemy's likeness is missing where his part of the figure is not sure.
const MORE_STAR_FACTS = {
  Aries: {
    Sheratan: { ly: 59, spectrum: 'A', name: 'the two signs', ptolemy: 'Mars and Saturn' },
    Bharani: { ly: 166, spectrum: 'B', name: 'a lunar mansion of India' },
    Mesarthim: { ly: 164, spectrum: 'A', ptolemy: 'Mars and Saturn' },
    Botein: { ly: 170, spectrum: 'K', name: 'the little belly', ptolemy: 'Venus' },
  },
  Taurus: {
    Elnath: { ly: 134, spectrum: 'B', name: 'the butting one', ptolemy: 'Mars' },
    Tianguan: { ly: 445, spectrum: 'B', name: 'gate of heaven', ptolemy: 'Mars' },
    Chamukuy: { ly: 150, spectrum: 'A', ptolemy: 'Saturn, partly Mercury' },
    Ain: { ly: 147, spectrum: 'K', name: 'the eye (of the bull)', ptolemy: 'Saturn, partly Mercury' },
    'Prima Hyadum': { ly: 162, spectrum: 'G', name: 'first of the Hyades', ptolemy: 'Saturn, partly Mercury' },
    'Secunda Hyadum': { ly: 156, spectrum: 'G', name: 'second of the Hyades', ptolemy: 'Saturn, partly Mercury' },
  },
  Gemini: {
    Alhena: { ly: 109, spectrum: 'A', name: 'the brand (on the neck of a camel)', ptolemy: 'Mercury, partly Venus' },
    Tejat: { ly: 232, spectrum: 'M', ptolemy: 'Mercury, partly Venus' },
    Mebsuta: { ly: 845, spectrum: 'G', name: 'the outstretched paw (of a lion)' },
    Propus: { ly: 385, spectrum: 'M', name: 'the forward foot', ptolemy: 'Mercury, partly Venus' },
    Alzirr: { ly: 59, spectrum: 'F', name: 'the button', ptolemy: 'Mercury, partly Venus' },
    Wasat: { ly: 60, spectrum: 'F', name: 'the middle', ptolemy: 'Saturn' },
    Mekbuda: { ly: 1376, spectrum: 'G', name: 'the folded paw (of a lion)' },
  },
  Cancer: {
    Tarf: { ly: 303, spectrum: 'K', name: 'the glance (of the lion)' },
    'Asellus Australis': { ly: 131, spectrum: 'K', name: 'southern donkey colt', ptolemy: 'Mars and the Sun' },
    Acubens: { ly: 188, spectrum: 'A', name: 'the claws', ptolemy: 'Saturn and Mercury' },
    'Asellus Borealis': { ly: 181, spectrum: 'A', name: 'northern donkey colt', ptolemy: 'Mars and the Sun' },
    Tegmine: { ly: 82, spectrum: 'G', name: 'the shell (of the crab)' },
  },
  Leo: {
    Algieba: { ly: 130, spectrum: 'K', name: 'the forehead (of the lion)', ptolemy: 'Saturn, partly Mercury' },
    Zosma: { ly: 58, spectrum: 'A', name: 'the girdle', ptolemy: 'Saturn and Venus' },
    'Ras Elased Australis': { ly: 247, spectrum: 'G', name: 'southern star of the lion’s head', ptolemy: 'Saturn, partly Mars' },
    Chertan: { ly: 165, spectrum: 'A', name: 'the rib (of the lion)' },
    Adhafera: { ly: 274, spectrum: 'F', name: 'the braid (of the lion’s mane)', ptolemy: 'Saturn, partly Mercury' },
    Subra: { ly: 130, spectrum: 'A' },
    Rasalas: { ly: 124, spectrum: 'K', name: 'northern star of the lion’s head', ptolemy: 'Saturn, partly Mars' },
    Alterf: { ly: 329, spectrum: 'K', name: 'the glance (of the lion)' },
  },
  Virgo: {
    Porrima: { ly: 38, spectrum: 'F', name: 'a Roman goddess of prophecy', ptolemy: 'Mercury, partly Venus' },
    Heze: { ly: 74, spectrum: 'A' },
    Minelauva: { ly: 198, spectrum: 'M', ptolemy: 'Mercury, partly Venus' },
    Zavijava: { ly: 36, spectrum: 'F', name: 'corner of the barking dog', ptolemy: 'Mercury, partly Mars' },
    Zaniah: { ly: 265, spectrum: 'A', name: 'the corner', ptolemy: 'Mercury, partly Venus' },
    Syrma: { ly: 73, spectrum: 'F', name: 'the trailing robe', ptolemy: 'Mercury, partly Mars' },
    Kang: { ly: 255, spectrum: 'K', name: 'the neck, a lunar mansion of China', ptolemy: 'Mercury, partly Mars' },
    Khambalia: { ly: 186, spectrum: 'A', ptolemy: 'Mercury, partly Mars' },
  },
  Libra: {
    Brachium: { ly: 288, spectrum: 'M', name: 'the arm' },
    Zubenelhakrabi: { ly: 163, spectrum: 'K', name: 'claw of the scorpion', ptolemy: 'Saturn, partly Mars' },
  },
  Scorpius: {
    Dschubba: { ly: 491, spectrum: 'B', name: 'the forehead (of the scorpion)', ptolemy: 'Mars, partly Saturn' },
    Larawag: { ly: 64, spectrum: 'K', ptolemy: 'Saturn, partly Venus' },
    Girtab: { ly: 483, spectrum: 'B', name: 'the scorpion', ptolemy: 'Saturn, partly Venus' },
    Lesath: { ly: 576, spectrum: 'B', name: 'the sting', ptolemy: 'Mercury and Mars' },
    Paikauhale: { ly: 474, spectrum: 'B', ptolemy: 'Mars, partly Jupiter' },
    Alniyat: { ly: 697, spectrum: 'B', ptolemy: 'Mars, partly Jupiter' },
    Fang: { ly: 586, spectrum: 'B', name: 'the room, a lunar mansion of China', ptolemy: 'Mars, partly Saturn' },
    Xamidimura: { ly: 501, spectrum: 'B', name: 'eyes of the lion', ptolemy: 'Saturn, partly Venus' },
    Pipirima: { ly: 474, spectrum: 'B', ptolemy: 'Saturn, partly Venus' },
    Iklil: { ly: 472, spectrum: 'B', name: 'the crown (of the forehead)' },
    Jabbah: { ly: 474, spectrum: 'B', name: 'the forehead (of the scorpion)' },
  },
  Ophiuchus: {
    Rasalhague: { ly: 49, spectrum: 'A', name: 'head of the serpent bearer', ptolemy: 'Saturn, partly Venus' },
    Sabik: { ly: 88, spectrum: 'A', name: 'the preceding one', ptolemy: 'Saturn, partly Venus' },
    'Yed Prior': { ly: 171, spectrum: 'M', name: 'the hand, the star ahead', ptolemy: 'Saturn, partly Venus' },
    Cebalrai: { ly: 82, spectrum: 'K', name: 'the shepherd’s dog', ptolemy: 'Saturn, partly Venus' },
    'Yed Posterior': { ly: 106, spectrum: 'G', name: 'the hand, the star behind', ptolemy: 'Saturn, partly Venus' },
    Marfik: { ly: 173, spectrum: 'A', name: 'the elbow', ptolemy: 'Saturn, partly Venus' },
  },
  Sagittarius: {
    'Kaus Australis': { ly: 143, spectrum: 'B', name: 'southern part of the bow', ptolemy: 'Jupiter and Mars' },
    Ascella: { ly: 88, spectrum: 'A', name: 'the armpit' },
    'Kaus Media': { ly: 348, spectrum: 'K', name: 'middle of the bow', ptolemy: 'Jupiter and Mars' },
    'Kaus Borealis': { ly: 78, spectrum: 'K', name: 'northern part of the bow', ptolemy: 'Jupiter and Mars' },
    Albaldah: { ly: 510, spectrum: 'F', name: 'the town' },
    Alnasl: { ly: 97, spectrum: 'K', name: 'the arrowhead', ptolemy: 'Mars and the Moon' },
    Polis: { spectrum: 'B', name: 'the city', ptolemy: 'Jupiter and Mars' },
    Rukbat: { ly: 182, spectrum: 'B', name: 'the archer’s knee' },
    'Arkab Prior': { ly: 314, spectrum: 'B', name: 'the hamstring, the star ahead', ptolemy: 'Jupiter and Saturn' },
    'Arkab Posterior': { ly: 134, spectrum: 'F', name: 'the hamstring, the star behind', ptolemy: 'Jupiter and Saturn' },
    Terebellum: { ly: 85, spectrum: 'G', ptolemy: 'Venus, partly Saturn' },
    Ainalrami: { ly: 1125, spectrum: 'K', name: 'the archer’s eye', ptolemy: 'the Sun and Mars' },
  },
  Capricornus: {
    Algedi: { ly: 106, spectrum: 'G', name: 'the goat', ptolemy: 'Venus, partly Mars' },
    Nashira: { ly: 157, spectrum: 'A', name: 'the lucky star of Nashira', ptolemy: 'Saturn and Jupiter' },
    Alshat: { ly: 253, spectrum: 'B', ptolemy: 'Venus, partly Mars' },
  },
  Aquarius: {
    Sadalsuud: { ly: 537, spectrum: 'G', name: 'the luckiest of the lucky', ptolemy: 'Saturn and Mercury' },
    Sadalmelik: { ly: 524, spectrum: 'G', name: 'lucky star of the king', ptolemy: 'Saturn and Mercury' },
    Skat: { ly: 161, spectrum: 'A', name: 'the leg' },
    Albali: { ly: 208, spectrum: 'A', name: 'the swallower', ptolemy: 'Saturn and Mercury' },
    Sadachbia: { ly: 164, spectrum: 'A', name: 'lucky star of the tents' },
    Ancha: { ly: 187, spectrum: 'G' },
    Situla: { ly: 214, spectrum: 'K', name: 'the bucket' },
  },
  Pisces: {
    Alpherg: { ly: 350, spectrum: 'G', ptolemy: 'Saturn and Jupiter' },
    Alrescha: { ly: 151, spectrum: 'A', name: 'the cord', ptolemy: 'Mars, partly Mercury' },
    Torcular: { ly: 279, spectrum: 'K', name: 'the wine press', ptolemy: 'Saturn and Jupiter' },
    Fumalsamakah: { ly: 408, spectrum: 'B', name: 'mouth of the fish', ptolemy: 'Mercury, partly Saturn' },
    Revati: { ly: 174, spectrum: 'A', name: 'a lunar mansion of India', ptolemy: 'Saturn, partly Mercury' },
  },
}
export const MORE_STARS = Object.entries(MORE_STAR_FACTS).map(([constellation, stars]) => ({ constellation, names: Object.keys(stars) }))
export const MORE_STAR_NAMES = MORE_STARS.flatMap(({ names }) => names)
for (const [constellation, stars] of Object.entries(MORE_STAR_FACTS)) {
  for (const [name, facts] of Object.entries(stars)) STAR_FACTS[name] = { constellation, ...facts }
}

export const SPECTRUM_COLOR = { B: 'blue-white', A: 'white', F: 'yellow-white', G: 'yellow', K: 'orange', M: 'red' }

// `ruler` is the traditional one; Uranus, Neptune and Pluto were added after they were discovered.
export const SIGN_FACTS = {
  Aries: { image: 'The Ram', quality: 'cardinal', ruler: 'Mars' },
  Taurus: { image: 'The Bull', quality: 'fixed', ruler: 'Venus' },
  Gemini: { image: 'The Twins', quality: 'mutable', ruler: 'Mercury' },
  Cancer: { image: 'The Crab', quality: 'cardinal', ruler: 'Moon' },
  Leo: { image: 'The Lion', quality: 'fixed', ruler: 'Sun' },
  Virgo: { image: 'The Maiden', quality: 'mutable', ruler: 'Mercury' },
  Libra: { image: 'The Scales', quality: 'cardinal', ruler: 'Venus' },
  Scorpio: { image: 'The Scorpion', quality: 'fixed', ruler: 'Mars', modernRuler: 'Pluto' },
  Sagittarius: { image: 'The Archer', quality: 'mutable', ruler: 'Jupiter' },
  Capricorn: { image: 'The Sea-goat', quality: 'cardinal', ruler: 'Saturn' },
  Aquarius: { image: 'The Water-bearer', quality: 'fixed', ruler: 'Saturn', modernRuler: 'Uranus' },
  Pisces: { image: 'The Fishes', quality: 'mutable', ruler: 'Jupiter', modernRuler: 'Neptune' },
}

// `circle` is how long the body takes to go once around the Sun, for the Moon around the Earth.
export const BODY_FACTS = {
  Sun: { meaning: 'self, vitality, will' },
  Moon: { circle: '27.3 days', meaning: 'feelings, habits, home' },
  Mercury: { circle: '88 days', meaning: 'thought, speech, exchange' },
  Venus: { circle: '225 days', meaning: 'love, beauty, pleasure' },
  Mars: { circle: '687 days', meaning: 'action, strength, conflict' },
  Jupiter: { circle: '11.9 years', meaning: 'growth, good fortune, generosity' },
  Saturn: { circle: '29.4 years', meaning: 'limits, time, persistence' },
  Uranus: { circle: '84 years', meaning: 'sudden change, invention, freedom' },
  Neptune: { circle: '165 years', meaning: 'dreams, sensitivity, confusion' },
  Pluto: { circle: '248 years', meaning: 'transformation, power, endings' },
  NNode: { title: 'North Node', what: 'Where the Moon’s path crosses the ecliptic going north', circle: '18.6 years', meaning: 'what one grows towards' },
  SNode: { title: 'South Node', what: 'Where the Moon’s path crosses the ecliptic going south', circle: '18.6 years', meaning: 'what one comes from' },
}

export const ANGLE_FACTS = {
  ASC: { title: 'Ascendant', what: 'The degree of the zodiac rising in the east', meaning: 'appearance, first approach to the world' },
  DSC: { title: 'Descendant', what: 'The degree of the zodiac setting in the west', meaning: 'partners, other people' },
  MC: { title: 'Midheaven', what: 'The degree of the zodiac crossing the meridian above', meaning: 'vocation, public standing' },
  IC: { title: 'Imum Coeli', what: 'The degree of the zodiac crossing the meridian below', meaning: 'home, roots, family' },
}

// The two kinds of Lilith differ in `what`, and `formula` is the sum for a birth by day and by night.
export const POINT_FACTS = {
  Lilith: {
    title: 'Black Moon Lilith', circle: '8.85 years', meaning: 'the hidden and untamed side, what is refused',
    what: { mean: 'The far end of the Moon’s orbit, evened out over time. An empty place, not a body', true: 'The far end of the Moon’s orbit as it is drawn at this very moment. An empty place, not a body; it swings to and fro within a month' },
  },
  Selena: { title: 'White Moon Selena', circle: '7 years', meaning: 'the bright side, conscience, protection; used mostly in Russian astrology', what: 'An imagined second moon on an even circle. Astronomy knows no such body' },
  Fortune: { title: 'Part of Fortune', meaning: 'well-being, luck, the body', what: 'A sum of three places in the chart, known since antiquity. Nothing stands there in the sky', formula: { day: 'Ascendant + Moon − Sun', night: 'Ascendant + Sun − Moon' } },
  Spirit: { title: 'Part of Spirit', meaning: 'intention, will, calling', what: 'The mirror image of the Part of Fortune across the Ascendant', formula: { day: 'Ascendant + Sun − Moon', night: 'Ascendant + Moon − Sun' } },
  Vertex: { title: 'Vertex', meaning: 'meetings that seem fated; an idea of the 20th century', what: 'Where the ecliptic crosses the sky exactly in the west. It depends on the place and the minute' },
}

export const ASPECT_MEANINGS = {
  conjunction: 'the two act as one',
  sextile: 'harmonious, an opening',
  square: 'tense, a push to act',
  trine: 'harmonious, flowing easily',
  opposition: 'tense, two sides to balance',
  semisextile: 'a slight link',
  semisquare: 'slight friction',
  quintile: 'talent, creativity',
  sesquiquadrate: 'slight friction',
  biquintile: 'talent, creativity',
  quincunx: 'an awkward fit, adjustment',
  parallel: 'works like a conjunction',
  contraparallel: 'works like an opposition',
}

export const SEASON_FACTS = {
  'March equinox': 'Spring begins in the north, autumn in the south; day and night are about equal',
  'June solstice': 'The longest day in the north, the shortest in the south',
  'September equinox': 'Autumn begins in the north, spring in the south; day and night are about equal',
  'December solstice': 'The shortest day in the north, the longest in the south',
}

// What single authors wrote about a planet, an aspect or an angle, retold in our own words. Each text must be found at the place in `work`;
// where an author wrote nothing, or we could not check it, there is no text. No passages from books under copyright.
// Checked on 29 December 2026, see ARCHITECTURE.md, "Voices of the authors".

const DISPUTED = 'Later tests did not agree with each other, and a French one published in 1996 found no effect.'
const NO_LINK = 'He checked this one too, and found no effect.'
const EXPERIMENT = 'A mathematician showed that chance is enough to explain it. Jung agreed, and saw in it an example of meaningful coincidence, not a proof.'

const SOUL = 'Tetrabiblos I.4, III.13, IV.10'
const ASPECTS = 'Tetrabiblos I.13'
const ALIEN = 'Signs this far apart are strangers to each other for him, and he counts no aspect between them.'
const SYMBOLS = 'The Planets and Their Symbols, 1966'
const PROCESS = 'Rudhyar, Raël, Astrological Aspects, 1980'
const HARMONY = 'Harmonice Mundi IV.5, 1619'
const VISIONS = 'Visions, 1932'
const TYPES = 'Birthtimes, 1983, ch. 1, 3'
const DEAN = 'Geoffrey Dean, astrology-and-science.com' // tells of these results; in the part of Birthtimes that we could read they are missing
const MATRICES = 'Archai 1, 2009, pp. 58–59'

const KEPLER_STRONGEST = 'For him an aspect is an angle between two rays that the soul feels as it feels harmony in music. This one is among the two strongest.'
const KEPLER_THIRD = 'He puts it third in strength, after the conjunction with the opposition and after the square.'
const KEPLER_FIFTH = 'One of the aspects he added himself, from the figure with five corners. Weaker than the old ones.'
const KEPLER_WEAKEST = 'He weighed it among the new aspects, and in the end put it among the weakest.'

export const VOICES = [
  {
    id: 'ptolemy', name: 'Ptolemy', who: 'astronomer of Alexandria, 2nd century',
    url: 'https://penelope.uchicago.edu/Thayer/E/Roman/Texts/Ptolemy/Tetrabiblos/home.html',
    body: {
      Sun: ['It warms and gently dries. Well placed, it leads a character to justice, honour and dignity. It rules young manhood, from 22 to 41: the time of ambition.', SOUL],
      Moon: ['It moistens, and warms a little with the light of the Sun. While it grows, gifts show more openly. It rules the first four years: quick growth and constant change.', SOUL],
      Mercury: ['Now it dries, now it moistens, and changes quickly. Strong, it makes people learned, shrewd and inventive; weak, fickle and untruthful. It rules the years from 4 to 14: learning.', SOUL],
      Venus: ['It warms a little and moistens more. Strong, it makes people cheerful, kind and fond of the arts; weak, careless and timid. It rules the years from 14 to 22: first love.', SOUL],
      Mars: ['It dries and burns. Strong, it makes people noble, brave and commanding; weak, cruel and unruly. It rules the years from 41 to 56: cares, and work while there is time.', SOUL],
      Jupiter: ['It warms and moistens in good measure. Strong, it makes people generous, just and dignified; weak, wasteful and conceited. It rules the years from 56 to 68: foresight and respect.', SOUL],
      Saturn: ['It cools and dries. Strong, it makes people austere, hard-working and deep in thought; weak, gloomy and petty. It rules old age, from 68 on.', SOUL],
    },
    aspect: {
      conjunction: ['He does not count it among the aspects, but uses it everywhere: two planets on the same side of the ecliptic truly join.', 'Tetrabiblos I.13, I.24'],
      sextile: ['Harmonious: it joins signs of the same gender.', ASPECTS],
      trine: ['Harmonious: it joins signs of the same gender.', ASPECTS],
      square: ['Disharmonious: it joins signs of opposite gender.', ASPECTS],
      opposition: ['Disharmonious, in his words, as the square is.', ASPECTS],
      semisextile: [ALIEN, 'Tetrabiblos I.16'],
      quincunx: [ALIEN, 'Tetrabiblos I.16'],
    },
  },
  {
    id: 'valens', name: 'Valens', who: 'astrologer of Antioch, 2nd century',
    url: 'https://www.skyscript.co.uk/pdf/pubs/texts/valens/riley/docs/Vettius_Valens_Riley.pdf',
    work: 'Anthologiae I.1',
    body: {
      Sun: ['The fire and light of the mind: rule, judgement, good name, the father and friends in high places. Its metal is gold.'],
      Moon: ['Its light is borrowed. It stands for life and birth, the mother, the home, the city and its people, and for travel. Its metal is silver.'],
      Mercury: ['Letters, numbers, argument and trade; brothers and youth. Its people are orators, doctors, architects, musicians and diviners.'],
      Venus: ['Love, friendship and marriage, good cheer, music, painting and fine things. Its people are craftsmen and goldsmiths.'],
      Mars: ['Force, war, quarrels and fire; also command, hunting and work with iron. Its colour is red.'],
      Jupiter: ['Children, love and alliances, plenty, justice and high office; release from what binds. Its metal is tin.'],
      Saturn: ['Solitude, delays, secrets and grief, but also work on the land and by the water. He calls it the star of Nemesis; its metal is lead.'],
    },
  },
  {
    id: 'kepler', name: 'Kepler', who: 'astronomer, 1571–1630', work: HARMONY,
    url: 'https://www.academia.edu/105228680/Musical_Theory_and_Astrological_Foundations_in_Kepler_The_Making_of_the_New_Aspects', // a study of the book, not the book
    aspect: {
      conjunction: [KEPLER_STRONGEST],
      opposition: [KEPLER_STRONGEST],
      square: ['He puts it second in strength, right after the conjunction and the opposition.'],
      trine: [KEPLER_THIRD],
      sextile: [KEPLER_THIRD],
      semisextile: ['He came to it late, after watching the weather, and then set it beside the trine and the sextile.'],
      quintile: [KEPLER_FIFTH],
      biquintile: [KEPLER_FIFTH],
      quincunx: ['He sets it beside the quintile, below the old aspects.'],
      semisquare: [KEPLER_WEAKEST],
      sesquiquadrate: [KEPLER_WEAKEST],
    },
  },
  {
    id: 'jung', name: 'Jung', who: 'psychologist, 1875–1961',
    body: {
      Sun: ['An image of consciousness: the daylight of the soul.', 'Mysterium Coniunctionis, § 501'],
      Moon: ['An image of another consciousness, whose mild light joins things rather than divides them. He thought it closer to women.', 'Mysterium Coniunctionis, § 223'],
      Mercury: ['As a planet, the intellect. In alchemy its spirit holds all opposites in itself: matter and spirit, a guide and a trickster.', 'Visions, 1932; Alchemical Studies, § 284, 303'],
      Venus: ['Love and the senses: a temperament that people once saw as a goddess.', VISIONS],
      Mars: ['Rage and the warlike temperament. The ancients met such a force as a god, not as a part of themselves.', VISIONS],
      Jupiter: ['The jovial temperament, like a very blue sky.', VISIONS],
      Saturn: ['Gloom, but also a tempter and a purifier. The alchemist’s talk with Saturn lets him see himself from outside his own ego.', 'Visions, 1932; Mysterium Coniunctionis, § 504'],
    },
    // Between two people only: he compared the charts of husbands and wives.
    couple: {
      'Moon-Sun': ['He compared the charts of 483 married couples. In the first group, of 180, this conjunction was the most frequent.', 'Synchronicity, 1952, § 880–884', EXPERIMENT],
      'Moon-Moon': ['He compared the charts of 483 married couples. In the second group, of 220, this conjunction was the most frequent.', 'Synchronicity, 1952, § 880–884', EXPERIMENT],
      'ASC-Moon': ['He compared the charts of 483 married couples. In the third group, of 83, this conjunction was the most frequent.', 'Synchronicity, 1952, § 880–884', EXPERIMENT],
    },
  },
  {
    id: 'gauquelin', name: 'Gauquelin', who: 'psychologist and statistician, 1928–1991',
    isTested: true, // figures, not a tradition
    body: {
      Sun: [NO_LINK, DEAN],
      Moon: ['In his figures, writers were born more often when the Moon had just risen or passed its highest point. Its type: sensitive, dreamy, impressionable.', TYPES, DISPUTED],
      Mercury: [NO_LINK, DEAN],
      Venus: ['He found no profession for it, and its type remained a mystery to him.', 'Birthtimes, 1983, ch. 3'],
      Mars: ['In his figures, champions and generals were born more often when Mars had just risen or passed its highest point. Its type: brave, strong-willed, full of energy.', TYPES, DISPUTED],
      Jupiter: ['In his figures, actors and politicians were born more often when Jupiter had just risen or passed its highest point. Its type: outgoing, talkative, a little vain.', TYPES, DISPUTED],
      Saturn: ['In his figures, scientists were born more often when Saturn had just risen or passed its highest point. Its type: quiet, methodical, turned inward.', TYPES, DISPUTED],
      Uranus: [NO_LINK, 'Birthtimes, 1983, ch. 2'],
      Neptune: [NO_LINK, 'Birthtimes, 1983, ch. 2'],
      Pluto: [NO_LINK, 'Birthtimes, 1983, ch. 2'],
    },
    angle: {
      ASC: ['The Moon, Mars, Jupiter and Saturn stood just past this place more often than usual at the births of famous people, each with its own professions.', TYPES, DISPUTED],
      MC: ['The Moon, Mars, Jupiter and Saturn stood just past this place more often than usual at the births of famous people, each with its own professions.', TYPES, DISPUTED],
    },
  },
  {
    id: 'grof', name: 'Grof', who: 'psychiatrist, born in 1931',
    url: 'https://archai.org/article-posts/holotropic-research-and-archetypal-astrology/', work: MATRICES,
    theory: { // for the cards of the four planets
      title: 'What are perinatal matrices?',
      before: 'Perinatal means “around birth”. Grof believes that the memory of being born stays deep in the mind as four sets of feelings and bodily sensations, one for each stage of birth. He named them the basic perinatal matrices.',
      list: [
        'First, Neptune: in the womb, before labour.',
        'Second, Saturn: labour has begun, the way out is closed.',
        'Third, Pluto: the way out is open, the struggle to be born.',
        'Fourth, Uranus: the birth itself.',
      ],
      after: [
        'In his view, similar experiences gather around them later in life: helplessness around the second, a fight with a strong opponent around the third, joy and fulfilment around the first and the fourth.',
        'It was Richard Tarnas who noticed that the matrices resemble these four planets. Mainstream science does not accept the theory: there is no good evidence that people remember their birth.',
      ],
      work: 'Spirituality Studies 1 (1), 2015, pp. 14, 18, 30', url: 'https://www.spirituality-studies.org/dp-volume1-issue1-spring2015/14/',
    },
    body: {
      Neptune: ['For him Neptune matches the first perinatal matrix: the child in the womb before labour begins. Peace, oneness without borders.'],
      Saturn: ['For him Saturn matches the second perinatal matrix: labour has begun and the womb squeezes, but the way out is still closed. Pressure, a feeling of no escape.'],
      Pluto: ['For him Pluto matches the third perinatal matrix: the way out has opened, and the child is pushing through. Struggle, a mighty elemental force.'],
      Uranus: ['For him Uranus matches the fourth perinatal matrix: the child is born. Sudden release, light and a new beginning.'],
    },
    pair: {
      'Pluto-Saturn': ['In his work with people, times under these two planets were often heavy, with a feeling of pressure.', 'Archai 1, 2009, pp. 59–60'],
      'Jupiter-Uranus': ['In his work with people, times under these two planets often brought sudden relief and breakthroughs.', 'Archai 1, 2009, pp. 59–60'],
    },
  },
  {
    id: 'rudhyar', name: 'Rudhyar', who: 'composer and astrologer, 1895–1985', work: SYMBOLS,
    url: 'https://khaldea.com/rudhyar/astroarticles/planetssymbols_1.shtml',
    aspectWork: PROCESS, // a book of its own, which the address does not have
    body: {
      Sun: ['The source: the power that keeps body and soul alive and seeks its fulfilment. It is not the will of the ego.'],
      Moon: ['The gift of adapting to what is around, and the rhythm of all life: birth, growth, ripeness, decline and birth again.'],
      Mercury: ['The mind of one person: it remembers what was lived through, sorts it and draws conclusions.'],
      Venus: ['The inner judgement of feeling: what of my experience is dear to me, and what is not.'],
      Mars: ['Energy that goes outward, and all that makes action possible.'],
      Jupiter: ['Joining with others: nobody copes alone, so there are society, faith, language and culture.'],
      Saturn: ['Form, law and discipline, the firm outline of the self. It is not evil by nature, and does harm only when it grows rigid.'],
      Uranus: ['A call from beyond the usual world: it is time to move on, and the ego must give way or change.'],
      Neptune: ['It dissolves what Uranus has cracked, the borders between people too. It can confuse, and it can unite.'],
      Pluto: ['The mind of all humanity, which gathers meaning from the experience of countless people.'],
    },
    aspect: {
      conjunction: ['The beginning of a cycle: pure possibility, not yet aware of itself.'],
      semisextile: ['The first focus: imagination begins to see what could be.'],
      semisquare: ['The idea goes out to other people, or falls apart on the way.'],
      sextile: ['Putting in order: something grows from what is found around.'],
      quintile: ['Creation, up to genius; at worst, restless play of the mind.'],
      square: ['A turning point: a decision that takes courage.'],
      trine: ['Expression: what was decided comes out easily, and asks for patience.'],
      sesquiquadrate: ['Ideas meet the world. If the needs of others are forgotten, there is a feeling of futility.'],
      biquintile: ['Creative power with an ideal, and the patience to look for a way until it is found.'],
      quincunx: ['Adjustment: something does not fit, and there is a chance to make up for a missed step.'],
      opposition: ['The peak of the cycle: a person meets what they have made as in a mirror, and understands it.'],
    },
  },
]

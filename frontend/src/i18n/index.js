// The languages of the site. The English text in the code is the key, and src/i18n/<language>/*.json have its
// translations. Text and labels of the page are translated on their way to the screen, see jsx-runtime.js, so most
// of the code knows nothing about languages. Only sentences with something put into them, and text drawn on a canvas,
// go through t(). How to add a text or a language: ARCHITECTURE.md, "Languages".

// `short` stands on the button, and `rtl` is for a language written from right to left. Each language needs a folder
// with its texts, and a line here.
export const LANGUAGES = [
  { code: 'en', short: 'EN', name: 'English' },
  { code: 'de', short: 'DE', name: 'Deutsch' },
  { code: 'es', short: 'ES', name: 'Español' },
  { code: 'fr', short: 'FR', name: 'Français' },
  { code: 'it', short: 'IT', name: 'Italiano' },
  { code: 'pl', short: 'PL', name: 'Polski' },
  { code: 'pt', short: 'PT', name: 'Português' },
  { code: 'uk', short: 'UA', name: 'Українська' },
  { code: 'ru', short: 'RU', name: 'Русский' },
  { code: 'zh', short: '中', name: '中文' },
  { code: 'ja', short: '日', name: '日本語' },
  { code: 'hi', short: 'हि', name: 'हिन्दी' },
  { code: 'ar', short: 'ع', name: 'العربية', rtl: true },
]

const KEY = 'chronos.language' // the prefix of all the other saved things
const FILES = import.meta.glob('./*/*.json', { import: 'default' })

const isKnown = code => LANGUAGES.some(language => language.code === code)

// What was chosen before, or else the first language of the browser that the site has.
function wantedLanguage() {
  try {
    const saved = localStorage.getItem(KEY)
    if (isKnown(saved)) return saved
  } catch {
    // Storage is turned off.
  }
  return (navigator.languages || [navigator.language]).map(code => code.toLowerCase().split('-')[0]).find(isKnown) || 'en'
}

export const language = wantedLanguage()
const isRightToLeft = Boolean(LANGUAGES.find(({ code }) => code === language).rtl)
const plural = new Intl.PluralRules(language)
const ORDER = ['zero', 'one', 'two', 'few', 'many', 'other']
const FORMS = plural.resolvedOptions().pluralCategories.sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b))

/** For text on a canvas. The pages have the same fonts from index.css: the first one has only the letters of English. */
export const CANVAS_FONT = `${language === 'en' ? '"Share Tech Mono", ' : ''}Iosevka, ui-monospace, monospace`

let texts = null // Map from English, or null while the page is in English
const inSmall = new Map() // the same by small letters, for texts that the code has changed to small or capital ones
const known = new Map() // what has been looked up

/** To be waited for before the rest of the code is loaded, as its constants are translated at once. */
export async function loadTexts() {
  document.documentElement.lang = language
  if (isRightToLeft) document.documentElement.dir = 'rtl'
  if (language === 'en') return
  const parts = await Promise.all(Object.entries(FILES).filter(([path]) => path.startsWith(`./${language}/`)).map(([, load]) => load()))
  texts = new Map(parts.flatMap(part => Object.entries(part)))
  for (const [english, text] of texts) if (!inSmall.has(english.toLowerCase())) inSmall.set(english.toLowerCase(), text)
}

/** The page is loaded again in the other language. */
export function changeLanguage(code) {
  try {
    localStorage.setItem(KEY, code)
  } catch {
    return
  }
  window.location.reload()
}

function find(text) {
  if (texts.has(text)) return texts.get(text)
  const small = text.toLowerCase()
  if (/^[IVX]+$/.test(text)) return undefined // a Roman number, not the Maya day Ix
  const found = inSmall.get(small)
  if (found === undefined) return undefined
  if (text === small && language !== 'de') return found.toLowerCase() // German writes nouns with a capital letter
  if (text === text.toUpperCase()) return found.toUpperCase()
  return found
}

function lookUp(text) {
  const [, before, middle, after] = text.match(/^(\s*)([\s\S]*?)(\s*)$/)
  if (!/[a-z]/i.test(middle)) return text.replaceAll(', ', comma(', '))
  return before + (find(middle) ?? inParts(middle) ?? (isRightToLeft ? withItsEnd(middle) : middle)) + after
}

// "Sun — Moon · trine · 2.31°" and "Vega 0.52°, Deneb 1.10°" are made of texts of their own, with numbers beside them.
const BETWEEN = /(^· | · | — | – |, |; |: | \(|\))/
const comma = between => isRightToLeft ? between.replace(',', '،').replace(';', '؛') : between
// The full stop of Latin words would go to their other end without this unseen mark.
const withItsEnd = latin => /[a-z][.)]$/i.test(latin) ? latin + '\u200e' : latin
const WITH_NUMBERS = /^(\d[\d.]* )?(.*?)( [\d.+-]+[°%]?)?$/
const LONGEST = 160 // a sentence without a translation is left alone

function inParts(text) {
  const parts = text.split(BETWEEN)
  if (parts.length > 1) {
    if (text.length > LONGEST && !text.includes(' · ')) return undefined
    let done = ''
    for (let i = 0; i < parts.length; i++) {
      // "Gdansk, Westerplatte" is one text of "Gdansk, Westerplatte, Poland".
      let last = Math.min(i + 4, parts.length - 1)
      while (last > i && !(last - i < parts.length - 1 && !BETWEEN.test(parts[i]) && find(parts.slice(i, last + 1).join('')))) last--
      done += last > i ? find(parts.slice(i, last + 1).join('')) : BETWEEN.test(parts[i]) ? comma(parts[i]) : translate(parts[i])
      i = last
    }
    return done
  }
  const [, first = '', words, last = ''] = text.match(WITH_NUMBERS)
  const found = (first || last) && find(words)
  return found ? first + found + last : undefined
}

/** A text in the language of the page, or as it is where there is no translation. */
export function translate(text) {
  if (!texts || typeof text !== 'string') return text
  if (!known.has(text)) {
    if (known.size > 20000) known.clear()
    known.set(text, lookUp(text))
  }
  return known.get(text)
}

/**
 * t('Sun'), t('Close@view') where the English word has more than one meaning, or t`${planet} in ${sign}` for a sentence with something in it, which is under "{0} in {1}" in the files.
 * What is put in is translated too. In a translation {1:in} takes the text "Aries@in" in place of "Aries", if there
 * is one, for another case of the word, and {0|год|года|лет} is a word that goes with the number {0}, in the order
 * of the forms in FORMS.
 */
export function t(strings, ...values) {
  if (typeof strings === 'string') return texts?.get(strings) ?? translate(strings.replace(/@\w+$/, ''))
  if (!texts) return String.raw({ raw: strings }, ...values)
  const key = strings.reduce((all, part, i) => `${all}{${i - 1}}${part}`)
  const [, before, middle, after] = key.match(/^(\s*)([\s\S]*?)(\s*)$/)
  const pattern = texts.get(middle)
  if (pattern === undefined) return String.raw({ raw: strings }, ...values.map(translate))
  return before + pattern.replace(/\{(\d+)(?::(\w+)|\|([^}]*))?\}/g, (_, index, form, words) => {
    const value = values[index]
    if (words) return wordFor(value, words.split('|'))
    if (form) return texts.get(`${value}@${form}`) ?? translate(String(value))
    return translate(String(value))
  }) + after
}

function wordFor(number, words) {
  const form = plural.select(Number(String(number).replace(/[^\d.-]/g, '')))
  return words[Math.min(FORMS.indexOf(form), words.length - 1)]
}

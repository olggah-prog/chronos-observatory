// Lists the texts of the site that a language has no translation for: npm run texts, or npm run texts -- ru.
// With --all it lists every text. It reads the code and the data, so a few words that nobody sees are in the list too;
// those are named in src/i18n/not-shown.json.
import { execSync } from 'node:child_process'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { parse } = require('@babel/parser')
const traverse = require('@babel/traverse').default
process.chdir(new URL('..', import.meta.url).pathname)

const json = path => JSON.parse(readFileSync(path, 'utf8'))
const found = new Map() // text -> where it is first
const add = (text, place) => {
  const clean = text.replace(/\s+/g, ' ').trim()
  if ((/[A-Za-z]{2}/.test(clean) || /^\{0\}.*\{1\}/.test(clean)) && !found.has(clean)) found.set(clean, place)
}

const LOOKS_LIKE_CODE = /^[a-z0-9_\-.:/#?=&+[\]()|\\^,<>*]+$/i
const STYLE = /(\btext-|\bbg-|\bflex|border|\bpx-|\bpy-|rounded|-translate-|absolute|\bmt-|\bmb-|\d(rem|px|fr)\b|rgba?\(|gradient|serif|monospace|^M[\d-]|prefers-|pointer:|width:)/
const SHOWN = ['title', 'buttonLabel', 'panelLabel', 'label', 'aria-label', 'aria-valuetext', 'placeholder', 'alt', 'hint', 'note', 'name', 'text']

for (const file of execSync('git ls-files src').toString().split('\n').filter(name => /\.jsx?$/.test(name) && !name.startsWith('src/i18n'))) {
  traverse(parse(readFileSync(file, 'utf8'), { sourceType: 'module', plugins: ['jsx'] }), {
    JSXText({ node }) { add(node.value, file) },
    StringLiteral({ node, parent }) {
      if (parent.type.startsWith('Import') || (parent.type === 'JSXAttribute' && !SHOWN.includes(parent.name.name))) return
      const { value } = node
      if (STYLE.test(value) && !/[.!?] /.test(value)) return
      if (LOOKS_LIKE_CODE.test(value) && !/^[A-Z][a-zé'-]+$/.test(value)) return
      add(value, file)
    },
    TaggedTemplateExpression({ node }) {
      if (node.tag.name === 't') add(node.quasi.quasis.map(({ value }, i) => (i ? `{${i - 1}}` : '') + value.cooked).join(''), file)
    },
  })
}

const DATA = {
  'src/data/history.json': ['title', 'name', 'country', 'note'],
  'src/data/times.json': ['title'],
  'src/data/babylonian_sky.json': ['name', 'god', 'sky', 'note', 'unsure'],
  'src/data/chinese_sky.json': ['meaning'],
  'src/data/sky_figures.json': ['name'],
  '../data/nakshatras.json': ['name', 'deity', 'star'],
  '../data/comets/lunar_mansions.json': ['meaning'],
  '../data/comets/comets.json': ['name', 'orbit_class', 'discovery', 'fate', 'photometry_note', 'note'],
  '../data/comets/records.json': ['civilization', 'region', 'meaning', 'description', 'quote', 'note', 'name', 'modern', 'work', 'passage', 'by'],
  '../data/people/proposed_births.json': ['name', 'description', 'life', 'by', 'why', 'place', 'country'],
}
for (const [file, fields] of Object.entries(DATA)) {
  const walk = (value, key) => {
    if (typeof value === 'string') { if (fields.includes(key)) add(value, file) } else if (Array.isArray(value)) value.forEach(item => walk(item, key))
    else if (value) Object.entries(value).forEach(([name, item]) => walk(item, name))
  }
  walk(json(file))
}

for (const text of json('src/i18n/also-shown.json')) if (!found.has(text)) found.set(text, 'src/i18n/also-shown.json') // put together by the code, or too short to be told from it

const notShown = new Set(json('src/i18n/not-shown.json'))
const [asked] = process.argv.slice(2).filter(word => !word.startsWith('--'))
const languages = asked ? [asked] : readdirSync('src/i18n', { withFileTypes: true }).filter(entry => entry.isDirectory()).map(entry => entry.name)
for (const language of languages) {
  const folder = `src/i18n/${language}`
  const texts = existsSync(folder) ? Object.assign({}, ...readdirSync(folder).map(file => json(`${folder}/${file}`))) : {}
  const known = new Set(Object.keys(texts).map(text => text.toLowerCase()))
  const missing = [...found].filter(([text]) => process.argv.includes('--all') || (!known.has(text.toLowerCase()) && !notShown.has(text)))
  const wrong = Object.entries(texts).filter(([english, text]) => [...english.matchAll(/\{\d+\}/g)].some(([mark]) => !text.includes(mark.slice(0, -1))))
  console.log(`${language}: ${missing.length} without a translation`)
  let last
  for (const [text, file] of missing) {
    if (file !== last) console.log(`\n# ${last = file}`)
    console.log(text)
  }
  for (const [english] of wrong) console.log(`\nSomething that is put in is missing in the translation of: ${english}`)
}

// React builds the page through this file (`jsxImportSource` in vite.config.js), so every text and label is
// translated in one place, just before it gets into the page. Components still get their English texts.
import { Fragment, jsx as build, jsxs as buildMany } from 'react/jsx-runtime'
import { translate } from './index'

const LABELS = ['title', 'aria-label', 'aria-valuetext', 'placeholder', 'alt', 'label']

const inner = child => typeof child === 'string' ? translate(child) : Array.isArray(child) ? child.map(inner) : child

function translated(type, props) {
  if (typeof type !== 'string' && type !== Fragment) return props
  const changed = { ...props }
  if ('children' in props) changed.children = inner(props.children)
  for (const label of LABELS) if (typeof props[label] === 'string') changed[label] = translate(props[label])
  return changed
}

export { Fragment }
export const jsx = (type, props, key) => build(type, translated(type, props), key)
export const jsxs = (type, props, key) => buildMany(type, translated(type, props), key)

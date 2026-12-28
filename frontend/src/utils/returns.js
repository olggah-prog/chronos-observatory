import { t } from '../i18n'

// What comes back to its place in the birth chart, see returns.py. `every` says how often.
export const RETURNS = {
  Saturn: { name: 'Saturn return', every: 'About every 29 years, often three times in a row' },
  Sun: { name: 'Solar return', every: 'Once a year, near the birthday' },
  Moon: { name: 'Lunar return', every: 'Every 27 days' },
}

/** "Saturn return 1 · pass 2 of 3". */
export function returnNote({ body, number, pass, passes }) {
  return t`${RETURNS[body].name} ${number}` + (passes > 1 ? ' · ' + t`pass ${pass} of ${passes}` : '')
}

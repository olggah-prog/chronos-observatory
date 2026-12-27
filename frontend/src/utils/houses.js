import { t } from '../i18n'

export const HOUSE_SYSTEMS = [
  { value: 'P', label: 'Placidus' },
  { value: 'W', label: 'Whole Sign' },
  { value: 'A', label: t('Equal@houses') },
  { value: 'K', label: 'Koch' },
  { value: 'R', label: 'Regiomontanus' },
  { value: 'C', label: 'Campanus' },
]

export const HOUSE_SYSTEM_LABELS = Object.fromEntries(HOUSE_SYSTEMS.map(({ value, label }) => [value, label]))

/** Whether the server may refuse a chart because this house system does not exist so far north or south. */
export const failsNearPoles = (system, latitude) => ['P', 'K'].includes(system) && Math.abs(latitude) > 66

// What can move around a birth chart: the planets of the day (transits), or the birth chart itself, moved on to
// that day of life by directions.py. The names are those of its answer.
export const MOVING = {
  transits: { label: 'Transits', row: 'Transit', whose: 'transit', here: 'Transits here', list: 'Transit — birth', hint: 'The planets as they stand in the sky on this day' },
  progressions: { label: 'Progressions', row: 'Progression', whose: 'progressed', here: 'Progressed planets here', list: 'Progressed — birth', hint: 'Secondary progressions: a day after the birth stands for a year of life' },
  solar_arc: { label: 'Solar arc', row: 'Solar arc', whose: 'by solar arc', here: 'Planets by solar arc here', list: 'Solar arc — birth', hint: 'The whole birth chart moves on by as much as the progressed Sun has moved, about a degree a year' },
}

const MOVING_ANGLE = /^(?:Progressed|Directed) (ASC|MC)$/

/** "ASC" for "Progressed ASC", and nothing for a planet or an angle of the birth chart. */
export const movingAngle = name => MOVING_ANGLE.exec(name)?.[1]

// Slow planets would need thousands of years of life to be pulled any distance in progressions.
const QUICK = ['Sun', 'Moon', 'Mercury', 'Venus', 'Mars']
export const canBePulled = (name, kind) => !movingAngle(name) && (kind !== 'progressions' || QUICK.includes(name))

/** The chart of the wheel: with directions, their planets and stars take the place of those in the sky of the day. */
export function chartOnWheel(data) {
  if (!data?.directed) return data
  const { planets, angles, stars, star_conjunctions, mansions } = data.directed
  // Eclipses and comets are of the day itself, so they do not go with these planets.
  return { ...data, planets: [...planets, ...angles], stars, star_conjunctions, mansions, eclipse: null, comets: [], comet_conjunctions: [] }
}

import { CIRCLE_R, clusterDots, hasCircle, isCluster, isSirius, outerRadius, siriusPoints, starColor, starDotRadius } from '../utils/stars'

// Every star is a dot of its own colour: the brighter the star, the larger. The four royal
// stars have a circle around the dot, and a star cluster is a group of small dots.
// Sirius is a seven-pointed star. A highlighted star is a little larger and glows.
export default function StarDot({ star, x, y, active, brightness }) {
  const color = starColor(star, active ? 1 : brightness)
  if (isSirius(star)) return <polygon points={siriusPoints(x, y, active ? 0.8 : 0)} fill={color}/>
  return (
    <>
      {isCluster(star)
        ? clusterDots(star).map(([dx, dy, r]) => <circle key={dx} cx={x + dx} cy={y + dy} r={r + (active ? 0.25 : 0)} fill={color}/>)
        : <circle cx={x} cy={y} r={starDotRadius(star) + (active ? 1 : 0)} fill={color}/>}
      {hasCircle(star) && <circle cx={x} cy={y} r={CIRCLE_R} fill="none" stroke={color} strokeWidth="1"/>}
    </>
  )
}

/** The mark of a star in running HTML. */
export function StarSample({ star, brightness, className = 'w-3 h-3', reach = 6 }) {
  const half = Math.max(reach, outerRadius(star) + 0.1)
  return (
    <svg viewBox={`${-half} ${-half} ${2 * half} ${2 * half}`} aria-hidden="true" className={'shrink-0 ' + className}>
      <StarDot star={star} x={0} y={0} brightness={brightness}/>
    </svg>
  )
}

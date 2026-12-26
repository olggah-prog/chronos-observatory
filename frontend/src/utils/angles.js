/** The short way round, from -180 to 180. */
export const signedArc = degrees => ((degrees % 360) + 540) % 360 - 180

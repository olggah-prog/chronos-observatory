"""Where the bodies of the sky are, and what follows from it: our own calculation for the whole site.

`ephemeris` reads the places of the Sun, Moon and planets from data made from DE441 of NASA's JPL. `times`, `frames` and `places` make
of them what is seen from the Earth on a date; `stars`, `houses`, `eclipses`, `brightness` and `visibility` do the rest. Precession,
nutation, aberration and the like are from ERFA (BSD licence), the free edition of the library of the International Astronomical Union.

Everything here is written from published formulas, named where they are used. Nothing is taken from Swiss Ephemeris, neither code nor
data: its licence asks to open the whole site or to pay. Results may be compared with it, but do not look into its source to write this.

Days are Julian days in Universal Time (`jd`) or in Terrestrial Time (`jd_tt`), one number or an array of them. Angles are degrees.
"""

"""How bright the Sun, Moon and planets are, in magnitudes."""
import numpy as np

from . import places
from .times import epoch, terrestrial

SUN = -26.74
SATURN_POLE = (40.589, 83.537)  # right ascension and declination of the axis of the rings, J2000 (IAU)


def _polynomial(x, *terms):
    return np.polynomial.polynomial.polyval(x, terms)


def _parts(name: str, jd) -> tuple:
    """Distances from the Sun and the Earth in AU, the angle at the body between the two, and its direction from each."""
    jd_tt = np.atleast_1d(np.asarray(terrestrial(jd), dtype=float))
    from_earth = places.vectors(name, jd_tt, geometric=True) / places.AU
    from_sun = from_earth - places.vectors("Sun", jd_tt, geometric=True) / places.AU
    far, near = np.linalg.norm(from_sun, axis=1), np.linalg.norm(from_earth, axis=1)
    cosine = np.sum(from_sun * from_earth, axis=1) / far / near
    return far, near, np.degrees(np.arccos(np.clip(cosine, -1.0, 1.0))), from_sun / far[:, None], from_earth / near[:, None], jd_tt


def illuminated(name: str, jd):
    """The lit part of the disc, from 0 to 1."""
    if name == "Sun":
        return 1.0 if np.ndim(jd) == 0 else np.ones(len(jd))
    lit = (1.0 + np.cos(np.radians(_parts(name, jd)[2]))) / 2.0
    return lit if np.ndim(jd) else float(lit[0])


def magnitude(name: str, jd):
    """The planets after Mallama and Hilton (2018), Computing apparent planetary magnitudes for The Astronomical Almanac, without the small
    differences between the sides of Mars and of Uranus; the Moon after Allen, Astrophysical Quantities (1976)."""
    if name == "Sun":
        distance = np.linalg.norm(places.vectors("Sun", np.atleast_1d(np.asarray(terrestrial(jd), dtype=float))), axis=1) / places.AU
        found = SUN + 5.0 * np.log10(distance)
        return found if np.ndim(jd) else float(found[0])
    far, near, phase, sunward, earthward, jd_tt = _parts(name, jd)
    if name == "Moon":
        found = -12.73 + 0.026 * phase + 4e-9 * phase ** 4 + 5.0 * np.log10(far * near * places.AU / 384400.0)
        return found if np.ndim(jd) else float(found[0])
    if name == "Mercury":
        light = _polynomial(phase, -0.613, 6.3280e-2, -1.6336e-3, 3.3644e-5, -3.4265e-7, 1.6893e-9, -3.0334e-12)
    elif name == "Venus":
        light = np.where(phase < 163.7, _polynomial(phase, -4.384, -1.044e-3, 3.687e-4, -2.814e-6, 8.938e-9),
                         _polynomial(phase, 236.05828, -2.81914, 8.39034e-3))
    elif name == "Mars":
        light = _polynomial(phase, -1.601, 0.02267, -0.0001302)
    elif name == "Jupiter":
        light = _polynomial(phase, -9.395, -3.7e-4, 6.16e-4)
    elif name == "Saturn":
        ra, dec = np.radians(SATURN_POLE)
        pole = np.array([np.cos(dec) * np.cos(ra), np.cos(dec) * np.sin(ra), np.sin(dec)])
        # How far the rings are open, for the Sun and for us; if one of us is on their dark side they count as closed.
        open_rings = np.sqrt(np.maximum(0.0, (sunward @ pole) * (earthward @ pole)))
        light = -8.914 - 1.825 * open_rings + 0.026 * phase - 0.378 * open_rings * np.exp(-2.25 * phase)
    elif name == "Uranus":
        light = _polynomial(phase, -7.110, 6.587e-3, 1.045e-4)
    elif name == "Neptune":
        light = -6.89 - 0.0054 * (np.clip(epoch(jd_tt), 1980.0, 2000.0) - 1980.0)
    else:
        light = -1.01 + 0.041 * phase
    found = light + 5.0 * np.log10(far * near)
    return found if np.ndim(jd) else float(found[0])

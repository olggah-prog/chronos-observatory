"""Where the bodies are seen from the centre of the Earth: apparent places, as in an almanac.

The light has been on its way for a while (light time), bends near the Sun, and comes in at a slant because the Earth moves
(aberration). All three are in the places, except where `geometric` says that the body itself is meant.
"""
from functools import lru_cache

import erfa
import numpy as np

from . import frames
from .ephemeris import barycentric, earth_from_sun, moon
from .frames import angles, turn
from .times import terrestrial

AU = 149597870.7  # km
LIGHT = 299792.458 * 86400.0  # km a day
SUN_SHADOW = erfa.SRS  # Schwarzschild radius of the Sun in AU
PLANETS = ("Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Uranus", "Neptune", "Pluto")
BODIES = ("Sun", "Moon") + PLANETS
NODES = ("NNode",)
APSIDES = ("Lilith", "TrueLilith")

# The mean node and perigee of the Moon, counted from the mean equinox of date, in degrees and Julian centuries from J2000. The form is that
# of Chapront. The numbers are fitted here to DE441 itself, to the orbit that the Moon has every 33 hours for 7000 years: around 2000 they are
# the usual ones to 0.0005°, and in 4000 BC, where the usual ones are 0.07° and 0.02° off, the mean of the true ones to some thousandths.
MEAN_NODE = (125.0445179, -1934.1363033, 0.00207368, 1.73912e-06, -1.549961e-08)
MEAN_PERIGEE = (83.3534365, 4069.0135477, -0.01033611, -1.26027e-05, 4.763358e-08)
MEAN_INCLINATION = 5.1453964
MEAN_DISTANCE = 384400.0  # km
GM_EARTH_MOON = (398600.435507 + 4902.800118) * 86400.0 ** 2  # km^3 / day^2, DE441
VELOCITY_STEP = 0.005  # days


def _length(vectors: np.ndarray) -> np.ndarray:
    return np.sqrt(np.einsum("...i,...i->...", vectors, vectors))


def earth(jd_tt: np.ndarray) -> tuple:
    """The Earth from the centre of mass of the solar system, its velocity in parts of that of light, and the Earth from the Sun."""
    step = 0.05
    days = np.concatenate([jd_tt - step, jd_tt, jd_tt + step])
    from_sun = earth_from_sun(days)
    before, now, after = (from_sun + barycentric("Sun", days)).reshape(3, -1, 3)
    return now, (after - before) / (2.0 * step) / LIGHT, from_sun[len(jd_tt):2 * len(jd_tt)]


def slanted(directions: np.ndarray, velocity: np.ndarray, earth_sun: np.ndarray) -> np.ndarray:
    """Aberration: unit vectors as they are for somebody who moves with the Earth."""
    slow = np.sqrt(1.0 - np.sum(velocity ** 2, axis=-1))
    return erfa.ab(directions, velocity, _length(earth_sun) / AU, slow)


def bent(directions: np.ndarray, from_sun: np.ndarray, earth_sun: np.ndarray) -> np.ndarray:
    """The way of the light past the Sun. `from_sun` is the direction in which the Sun sees the body."""
    distance = _length(earth_sun)
    # Right behind the Sun nothing is seen; the limit keeps the angle from growing there without end.
    return erfa.ld(1.0, directions, from_sun, earth_sun / distance[..., None], distance / AU, 1e-5)


def vectors(name: str, jd_tt: np.ndarray, geometric: bool = False) -> np.ndarray:
    """From the centre of the Earth to a body, in km and the frame of the data, for an array of days."""
    if geometric:
        return moon(jd_tt) if name == "Moon" else barycentric(name, jd_tt) - barycentric("Earth", jd_tt)
    here, velocity, earth_sun = earth(jd_tt)
    if name == "Moon":
        # The Moon goes along with the Earth, so what counts is its way around the Earth and that of the two while the light comes.
        delay = _length(moon(jd_tt)) / LIGHT
        way = moon(jd_tt - delay) - velocity * LIGHT * delay[:, None]
    else:
        delay = np.zeros(len(jd_tt))
        for _ in range(3):
            sun = barycentric("Sun", jd_tt - delay)
            place = sun if name == "Sun" else barycentric(name, jd_tt - delay)
            way = place - here
            delay = _length(way) / LIGHT
    distance = _length(way)[:, None]
    seen = way / distance
    if name not in ("Sun", "Moon"):
        from_sun = place - sun
        seen = bent(seen, from_sun / _length(from_sun)[:, None], earth_sun)
    return slanted(seen, velocity, earth_sun) * distance


def mean_node(jd_tt):
    return np.polynomial.polynomial.polyval(frames.centuries(jd_tt), MEAN_NODE) % 360.0


def _mean_apogee(jd_tt) -> tuple:
    """Longitude and latitude of the far end of the Moon's mean orbit, which is tilted to the ecliptic."""
    node = mean_node(jd_tt)
    along = np.radians(np.polynomial.polynomial.polyval(frames.centuries(jd_tt), MEAN_PERIGEE) + 180.0 - node)
    tilt = np.radians(MEAN_INCLINATION)
    longitude = node + np.degrees(np.arctan2(np.sin(along) * np.cos(tilt), np.cos(along)))
    return longitude % 360.0, np.degrees(np.arcsin(np.sin(along) * np.sin(tilt)))


def _true_apogee(jd_tt) -> np.ndarray:
    """The far end of the ellipse on which the Moon would go on if only the Earth pulled at it, as a vector in the frame of the data."""
    step = VELOCITY_STEP
    place = moon(jd_tt)
    velocity = (8.0 * (moon(jd_tt + step) - moon(jd_tt - step)) - moon(jd_tt + 2 * step) + moon(jd_tt - 2 * step)) / (12.0 * step)
    momentum = np.cross(place, velocity)
    to_perigee = np.cross(velocity, momentum) / GM_EARTH_MOON - place / _length(place)[..., None]
    flattening = _length(to_perigee)
    size = np.sum(momentum ** 2, axis=-1) / GM_EARTH_MOON / (1.0 - flattening ** 2)
    return -to_perigee / flattening[..., None] * (size * (1.0 + flattening))[..., None]


def _on_ecliptic(name: str, jd_tt: np.ndarray) -> np.ndarray:
    """Places on the ecliptic and true equinox of date, in km."""
    if name in BODIES:
        return turn(frames.to_ecliptic(jd_tt), vectors(name, jd_tt))
    if name == "TrueLilith":
        return turn(frames.to_ecliptic(jd_tt), _true_apogee(jd_tt))
    if name == "NNode":
        longitude, latitude = mean_node(jd_tt), 0.0
    elif name == "Lilith":
        longitude, latitude = _mean_apogee(jd_tt)
    else:
        raise ValueError(f"Unknown body: {name}.")
    return frames.direction(longitude + frames.nutation(jd_tt)[0], latitude) * MEAN_DISTANCE


def ecliptic_tt(name: str, jd_tt, zodiac: str = "tropical") -> np.ndarray:
    """Longitude and latitude in degrees, and the distance in AU; as the last axis of an array.

    `zodiac` is tropical, or one of `frames.ZODIACS`.
    """
    days = np.atleast_1d(np.asarray(jd_tt, dtype=float))
    longitude, latitude, distance = angles(_on_ecliptic(name, days))
    if zodiac != "tropical":
        longitude = (longitude - frames.ayanamsha(days, zodiac)) % 360.0
    found = np.stack([longitude, latitude, distance / AU], axis=-1)
    return found if np.ndim(jd_tt) else found[0]


@lru_cache(maxsize=4096)
def _ecliptic_once(name: str, jd: float, zodiac: str) -> tuple:
    return tuple(float(value) for value in ecliptic_tt(name, terrestrial(jd), zodiac))


def ecliptic(name: str, jd, zodiac: str = "tropical"):
    """The same at a day of Universal Time; for one day a tuple."""
    return _ecliptic_once(name, float(jd), zodiac) if np.ndim(jd) == 0 else ecliptic_tt(name, terrestrial(jd), zodiac)


def speed(name: str, jd, zodiac: str = "tropical"):
    """Degrees of longitude a day."""
    step = VELOCITY_STEP
    days = np.atleast_1d(np.asarray(jd, dtype=float))
    around = ecliptic(name, np.concatenate([days - step, days + step]), zodiac)[:, 0].reshape(2, -1)
    found = ((around[1] - around[0] + 180.0) % 360.0 - 180.0) / (2.0 * step)
    return found if np.ndim(jd) else float(found[0])


def equatorial_vectors(name: str, jd) -> np.ndarray:
    """From the centre of the Earth, in AU: x to the true equinox of date, z to the north pole."""
    days = np.atleast_1d(np.asarray(jd, dtype=float))
    jd_tt = terrestrial(days)
    if name in BODIES:
        found = turn(frames.to_equator(jd_tt), vectors(name, jd_tt)) / AU
    else:
        found = turn(frames.about_x(-frames.nutation(jd_tt)[2]), _on_ecliptic(name, jd_tt)) / AU
    return found if np.ndim(jd) else found[0]


@lru_cache(maxsize=4096)
def _equatorial_once(name: str, jd: float) -> tuple:
    return tuple(float(value) for value in angles(equatorial_vectors(name, jd)))


def equatorial(name: str, jd):
    """Right ascension and declination in degrees, and the distance in AU, as the last axis of an array; for one day a tuple."""
    return _equatorial_once(name, float(jd)) if np.ndim(jd) == 0 else np.stack(angles(equatorial_vectors(name, jd)), axis=-1)

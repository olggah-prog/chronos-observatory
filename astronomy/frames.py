"""The ecliptic and the equator of a date, and the sidereal zodiacs."""
from functools import lru_cache

import erfa
import numpy as np

from .times import CENTURY, J2000, epoch

# A sidereal zodiac: the day on which it is fixed (Terrestrial Time), and how far it then was behind the tropical one of mean equinox.
# Fagan and Bradley: the vernal point was at 335°57'28.64" of their zodiac at the beginning of the Besselian year 1950.
# Lahiri: 23°15'00.658" on 21 March 1956 by the Indian Astronomical Ephemeris, counted from the true equinox, 16.77" of nutation included.
ZODIACS = {
    "fagan_bradley": (2433282.42346, 24.0 + 2.0 / 60.0 + 31.36 / 3600.0),
    "lahiri": (2435553.5, 23.0 + 15.0 / 60.0 + (0.658 - 16.77) / 3600.0),
}


def turn(matrix: np.ndarray, vectors: np.ndarray) -> np.ndarray:
    return np.einsum("...ij,...j->...i", matrix, vectors)


def angles(vectors: np.ndarray) -> tuple:
    """Longitude and latitude, or right ascension and declination, and length."""
    x, y, z = np.moveaxis(np.asarray(vectors, dtype=float), -1, 0)
    flat = np.hypot(x, y)
    return np.degrees(np.arctan2(y, x)) % 360.0, np.degrees(np.arctan2(z, flat)), np.hypot(flat, z)


def direction(longitude, latitude) -> np.ndarray:
    longitude, latitude = np.radians(longitude), np.radians(latitude)
    return np.stack(np.broadcast_arrays(
        np.cos(latitude) * np.cos(longitude), np.cos(latitude) * np.sin(longitude), np.sin(latitude),
    ), axis=-1)


def about_x(degrees) -> np.ndarray:
    """The matrix that turns the axes about the first of them: by the obliquity it leads from the equator to the ecliptic."""
    angle = np.radians(np.asarray(degrees, dtype=float))
    out = np.zeros(angle.shape + (3, 3))
    out[..., 0, 0] = 1.0
    out[..., 1, 1] = out[..., 2, 2] = np.cos(angle)
    out[..., 1, 2], out[..., 2, 1] = np.sin(angle), -np.sin(angle)
    return out


def about_z(degrees) -> np.ndarray:
    angle = np.radians(np.asarray(degrees, dtype=float))
    out = np.zeros(angle.shape + (3, 3))
    out[..., 2, 2] = 1.0
    out[..., 0, 0] = out[..., 1, 1] = np.cos(angle)
    out[..., 0, 1], out[..., 1, 0] = np.sin(angle), -np.sin(angle)
    return out


def mean_ecliptic(jd_tt) -> np.ndarray:
    """From the frame of the data to the ecliptic and mean equinox of date (Vondrák, Capitaine and Wallace 2011)."""
    return erfa.ltecm(epoch(jd_tt))


@lru_cache(maxsize=4096)
def _nutation_once(jd_tt: float) -> tuple:
    return tuple(float(value) for value in _nutation(jd_tt))


@lru_cache(maxsize=32)
def _nutation_of_days(days: bytes) -> tuple:
    """For many days at once. It takes longest of all here, and is asked for again for each body."""
    found = _nutation(np.frombuffer(days))
    for value in found:
        value.flags.writeable = False
    return found


def _nutation(jd_tt) -> tuple:
    poles = erfa.ltpecl(epoch(jd_tt)), erfa.ltpequ(epoch(jd_tt))
    mean = np.degrees(np.arcsin(np.linalg.norm(np.cross(*poles), axis=-1)))
    longitude, tilt = (np.degrees(value) for value in erfa.nut06a(jd_tt, 0.0))
    return longitude, tilt, mean + tilt


def nutation(jd_tt) -> tuple:
    """Nutation in longitude, in obliquity, and the true obliquity of the ecliptic."""
    return _nutation_once(float(jd_tt)) if np.ndim(jd_tt) == 0 else _nutation_of_days(np.asarray(jd_tt, dtype=float).tobytes())


def to_ecliptic(jd_tt) -> np.ndarray:
    """From the frame of the data to the ecliptic and true equinox of date."""
    return about_z(-np.asarray(nutation(jd_tt)[0])) @ mean_ecliptic(jd_tt)


def to_equator(jd_tt) -> np.ndarray:
    """From the frame of the data to the true equator and equinox of date."""
    return about_x(-np.asarray(nutation(jd_tt)[2])) @ to_ecliptic(jd_tt)


def ecliptic_j2000() -> np.ndarray:
    return mean_ecliptic(J2000)


def to_equator_j2000() -> np.ndarray:
    """From the frame of the data to the mean equator and equinox of J2000, which are 0.02" away."""
    return erfa.ltpb(2000.0)


@lru_cache(maxsize=None)
def _zodiac_frame(zodiac: str) -> np.ndarray:
    return mean_ecliptic(ZODIACS[zodiac][0])


def ayanamsha(jd_tt, zodiac: str = "fagan_bradley", mean: bool = False):
    """How far the sidereal zodiac is behind the tropical one of true equinox, or of the mean one.

    It is the way that the equinox has gone since the day of the definition, measured on the ecliptic of that day.
    """
    _, then = ZODIACS[zodiac]
    equinox = mean_ecliptic(jd_tt)[..., 0, :]
    gone = angles(turn(_zodiac_frame(zodiac), equinox))[0]
    value = (then - gone + 180.0) % 360.0 - 180.0
    return value if mean else value + nutation(jd_tt)[0]


def centuries(jd_tt):
    return (jd_tt - J2000) / CENTURY

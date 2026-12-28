"""Places of the named stars, which move by themselves and are carried along by precession."""
import json
import os
from functools import lru_cache

import numpy as np

from . import frames
from .ephemeris import DATA
from .frames import angles, turn
from .places import AU, bent, earth, slanted
from .times import J2000, terrestrial

PARSEC = 648000.0 / np.pi * AU  # km


@lru_cache(maxsize=1)
def catalogue() -> dict:
    with open(os.path.join(DATA, "stars.json"), encoding="utf-8") as file:
        return json.load(file)["stars"]


def magnitude(name: str) -> float:
    return catalogue()[name]["magnitude"]


@lru_cache(maxsize=256)
def _motions(names: tuple) -> tuple:
    """Vectors from the centre of mass of the solar system at J2000 in km, and how they grow in a day."""
    places, motions = [], []
    for star in (catalogue()[name] for name in names):
        ra, dec = np.radians(star["ra"]), np.radians(star["dec"])
        outward = np.array([np.cos(dec) * np.cos(ra), np.cos(dec) * np.sin(ra), np.sin(dec)])
        east = np.array([-np.sin(ra), np.cos(ra), 0.0])
        north = np.array([-np.sin(dec) * np.cos(ra), -np.sin(dec) * np.sin(ra), np.cos(dec)])
        distance = star["distance_pc"] * PARSEC
        a_day = np.radians(1.0 / 3.6e6) / 365.25 * distance
        places.append(outward * distance)
        motions.append((east * star["pm_ra_mas"] + north * star["pm_dec_mas"]) * a_day + outward * star["velocity_km_s"] * 86400.0)
    return np.array(places), np.array(motions)


def vectors(names: tuple, jd_tt: float, apparent: bool = True) -> np.ndarray:
    """From the Earth to stars at one moment, one row for each, in km and the frame of the data.

    Not `apparent` leaves out aberration and the bending of light, so that only the stars themselves move.
    """
    places, motions = _motions(names)
    here, velocity, earth_sun = earth(np.array([jd_tt]))
    way = places + motions * (jd_tt - J2000) - here
    distance = np.linalg.norm(way, axis=1)[:, None]
    seen = way / distance
    if apparent:
        velocity, earth_sun = (np.broadcast_to(value, seen.shape) for value in (velocity, earth_sun))
        seen = slanted(bent(seen, seen, earth_sun), velocity, earth_sun)
    return seen * distance


def ecliptic(names, jd: float, zodiac: str = "tropical") -> np.ndarray:
    """Longitude, latitude and distance in AU of stars at a day of Universal Time, one row for each."""
    jd_tt = float(terrestrial(jd))
    longitude, latitude, distance = angles(turn(frames.to_ecliptic(jd_tt), vectors(tuple(names), jd_tt)))
    if zodiac != "tropical":
        longitude = (longitude - frames.ayanamsha(jd_tt, zodiac)) % 360.0
    return np.stack([longitude, latitude, distance / AU], axis=-1)


def equatorial(names, jd: float, apparent: bool = True) -> np.ndarray:
    """Right ascension, declination and distance in AU, of the equator and equinox of date."""
    jd_tt = float(terrestrial(jd))
    right_ascension, declination, distance = angles(turn(frames.to_equator(jd_tt), vectors(tuple(names), jd_tt, apparent)))
    return np.stack([right_ascension, declination, distance / AU], axis=-1)

"""Places of the Sun, Moon and planets in space, from data/ephemeris, which tools/build_ephemeris.py makes from DE441 of JPL.

Vectors are in kilometres, in the frame of DE441 (ICRF: nearly the equator and equinox of J2000).
"""
import json
import os
from functools import lru_cache

import numpy as np

DATA = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "data", "ephemeris")
MOON_PART = 1.0 / (1.0 + 81.3005682214972154)  # of the mass of the Earth and Moon together, in DE441
LAST_DAY = 2818000.5  # in April 3003; the data go on for some months more
OUT_OF_DATA = "There are no places of the planets for this time."


class OutOfData(ValueError):
    """The time is before 4019 BC or after 3004 AD."""


@lru_cache(maxsize=1)
def _index() -> dict:
    with open(os.path.join(DATA, "index.json"), encoding="utf-8") as file:
        return json.load(file)


@lru_cache(maxsize=None)
def _table(name: str) -> np.ndarray:
    entry = _index()["bodies"][name]
    row = np.dtype([(f"n{length}", f"<i{length}", (number, 3)) for length, number in entry["groups"]])
    return np.asarray(np.memmap(os.path.join(DATA, f"{name.lower()}.bin"), dtype=row, mode="r"))


def series(name: str, jd_tt: np.ndarray) -> np.ndarray:
    """One of the series of the data, at an array of days: Moon from the Earth, EMB (the centre of mass of the Earth and
    Moon), Mercury, Venus and Mars from the Sun, and the Sun and the others from the centre of mass of the solar system."""
    index, table = _index(), _table(name)
    entry = index["bodies"][name]
    part = (jd_tt - index["first_jd"]) / entry["days"]
    row = np.floor(part).astype(int)
    if row.size and (row.min() < 0 or row.max() >= len(table)):
        raise OutOfData(OUT_OF_DATA)
    rows = table[row]
    terms = np.concatenate([rows[f"n{length}"] for length, _ in entry["groups"]], axis=1)
    # The Chebyshev polynomial of degree k is the cosine of k times an angle whose cosine is x.
    angle = np.arccos((part - row) * 2.0 - 1.0)
    waves = np.cos(angle[:, None] * np.arange(terms.shape[1]))
    return np.einsum("nk,nkc->nc", waves, terms) * entry["unit_km"]


def moon(jd_tt: np.ndarray) -> np.ndarray:
    """The Moon from the centre of the Earth."""
    return series("Moon", jd_tt)


def earth_from_sun(jd_tt: np.ndarray) -> np.ndarray:
    return series("EMB", jd_tt) - MOON_PART * series("Moon", jd_tt)


def barycentric(name: str, jd_tt: np.ndarray) -> np.ndarray:
    """The Earth, Sun, Moon or a planet from the centre of mass of the solar system."""
    if name == "Sun":
        return series("Sun", jd_tt)
    if name == "Earth":
        return series("Sun", jd_tt) + earth_from_sun(jd_tt)
    if name == "Moon":
        return barycentric("Earth", jd_tt) + series("Moon", jd_tt)
    if _index()["bodies"][name]["centre"] == "Sun":
        return series("Sun", jd_tt) + series(name, jd_tt)
    return series(name, jd_tt)

"""Makes the times in which every two of the slow planets, Jupiter to Pluto, are in one of the five great aspects, from 4000 BC to 2999 AD:
frontend/src/data/slow_aspects.json, for "Spirit of the times" on the page.

Run from the root: python -m tools.build_slow_aspects

An aspect lasts from the first day within its orb to the last one. In between the planets may leave the orb for some months and come back, as
both seem to go backwards every year. A row is [number of the aspect in ASPECTS, first day, days that it lasts, days from the first to each exact one];
days are counted from 1970, and the exact ones have two places after the point.
"""
import json
import os
from itertools import combinations
from multiprocessing import Pool

import numpy as np

from astronomy import places
from sky_engine import FIRST_MOMENT, LAST_MOMENT

FILE = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "frontend", "src", "data", "slow_aspects.json")
PLANETS = ("Jupiter", "Saturn", "Uranus", "Neptune", "Pluto")
ASPECTS = [("conjunction", 0, 15), ("opposition", 180, 15), ("trine", 120, 10), ("sextile", 60, 6), ("square", 90, 10)]  # name, angle, orb
STEP = 2.0
UNIX = 2440587.5


def periods(angle: np.ndarray, days: np.ndarray) -> list:
    """`angle` is how far one planet is ahead of the other, growing without a jump at 360°."""
    found = []
    for number, (_, aspect, orb) in enumerate(ASPECTS):
        for side in {aspect, 360 - aspect if aspect else 0}:
            for turn in range(int(angle.min() // 360) - 1, int(angle.max() // 360) + 2):
                off = angle - (turn * 360 + side)
                inside = np.flatnonzero(np.abs(off) <= orb)
                if not len(inside):
                    continue
                first, last = inside[0], inside[-1]
                part = off[first:last + 1]
                at = np.flatnonzero(np.diff(np.sign(part)))
                found.append((days[first], number, side, days[last], days[first + at].tolist()))
    return sorted(found)


def exactly(fast: str, slow: str, left: np.ndarray, angle: np.ndarray) -> np.ndarray:
    """The moments within a step after `left` at which one planet is `angle` ahead of the other."""
    off = lambda at: (places.ecliptic(fast, at)[:, 0] - places.ecliptic(slow, at)[:, 0] - angle + 180.0) % 360.0 - 180.0
    right = left + STEP
    rising = off(left) < 0
    for _ in range(12):  # to a minute
        middle = (left + right) / 2.0
        early = (off(middle) < 0) == rising
        left, right = np.where(early, middle, left), np.where(early, right, middle)
    return (left + right) / 2.0


def rows(pair: tuple, angle: np.ndarray, days: np.ndarray) -> list:
    found = periods(angle, days)
    moments = iter(exactly(*pair, np.array([day for *_, at in found for day in at]), np.array([float(side) for _, _, side, _, at in found for _ in at])).tolist())
    made = []
    for first, number, _, last, at in found:
        start = round(first - UNIX)
        made.append([number, start, round(last - UNIX) - start, *(round(next(moments) - UNIX - start, 2) for _ in at)])
    return made


def longitudes(name: str, days: np.ndarray) -> np.ndarray:
    return np.concatenate([places.ecliptic(name, part)[:, 0] for part in np.array_split(days, 80)])


def build() -> dict:
    days = np.arange(FIRST_MOMENT.julian_day, LAST_MOMENT.julian_day, STEP)
    with Pool() as pool:
        of = dict(zip(PLANETS, pool.starmap(longitudes, [(name, days) for name in PLANETS])))
        pairs = list(combinations(PLANETS, 2))
        made = pool.starmap(rows, [((fast, slow), np.unwrap(of[fast] - of[slow], period=360.0), days) for fast, slow in pairs], chunksize=1)
    return {f"{fast}-{slow}": found for (fast, slow), found in zip(pairs, made)}


if __name__ == "__main__":
    pairs = build()
    with open(FILE, "w", encoding="utf-8") as file:
        file.write("{" + ",\n".join(f'"{pair}": {json.dumps(found, separators=(",", ":"))}' for pair, found in pairs.items()) + "}\n")
    for pair, found in pairs.items():
        print(f"{pair}: {len(found)} aspects")

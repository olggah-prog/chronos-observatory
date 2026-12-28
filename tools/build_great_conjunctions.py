"""Makes frontend/src/data/great_conjunctions.json: every meeting of Jupiter and Saturn from 4000 BC to 2999 AD.

Run from the root: python -m tools.build_great_conjunctions

They meet when both have the same longitude on the ecliptic of the date. Mostly that happens once in about 20 years, and sometimes three
times within a year, when the Earth overtakes them just then. Between two meetings Jupiter goes ahead of Saturn by a quarter, a half and
three quarters of the circle, each of them once, three or even five times.
"""
import json
import os

import numpy as np

from astronomy import places
from sky_engine import FIRST_MOMENT, LAST_MOMENT, _zodiac_name

TARGET = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "frontend", "src", "data", "great_conjunctions.json")
STEP = 5.0  # days
UNIX = 2440587.5


def ahead(days: np.ndarray) -> np.ndarray:
    """By how many degrees Jupiter is ahead of Saturn."""
    return places.ecliptic("Jupiter", days)[:, 0] - places.ecliptic("Saturn", days)[:, 0]


def crossings() -> list:
    """(day, quarter) in the order of time; the quarter goes on growing: 4 is the second conjunction, 5 the square after it."""
    days = np.arange(FIRST_MOMENT.julian_day, LAST_MOMENT.julian_day, STEP)
    angle = np.concatenate([ahead(part) for part in np.array_split(days, 40)])
    angle = np.unwrap(angle, period=360.0) / 90.0
    found = []
    for quarter in range(int(np.ceil(angle.min())), int(np.floor(angle.max())) + 1):
        for i in np.nonzero(np.diff(np.sign(angle - quarter)))[0]:
            found.append((i, quarter))
    left = np.array([days[i] for i, _ in found])
    right = left + STEP
    goal = np.array([quarter * 90.0 for _, quarter in found])
    off = lambda at: (ahead(at) - goal + 180.0) % 360.0 - 180.0
    rising = off(left) < 0
    for _ in range(18):  # to a few seconds
        middle = (left + right) / 2.0
        early = (off(middle) < 0) == rising
        left, right = np.where(early, middle, left), np.where(early, right, middle)
    return sorted(zip(((left + right) / 2.0).tolist(), (quarter for _, quarter in found)))


def build() -> dict:
    found = crossings()
    first = min(quarter for _, quarter in found if quarter % 4 == 0)
    meetings = []
    for number in range(first, max(quarter for _, quarter in found) + 1, 4):
        quarters = [[day for day, quarter in found if quarter == number + part] for part in range(4)]
        if not quarters[0]:
            break
        days = np.array(quarters[0])
        jupiter = {zodiac: places.ecliptic("Jupiter", days, _zodiac_name(zodiac)) for zodiac in ("tropical", "sidereal")}
        apart = np.abs(jupiter["tropical"][:, 1] - places.ecliptic("Saturn", days)[:, 1])
        meetings.append({
            # In minutes since 1970, as the page counts in milliseconds.
            "at": [round((day - UNIX) * 1440) for day in quarters[0]],
            "tropical": [round(value, 3) % 360 for value in jupiter["tropical"][:, 0].tolist()],
            "sidereal": [round(value, 3) % 360 for value in jupiter["sidereal"][:, 0].tolist()],
            "apart": [round(value, 2) for value in apart.tolist()],
            "square": [round((day - UNIX) * 1440) for day in quarters[1]],
            "opposition": [round((day - UNIX) * 1440) for day in quarters[2]],
            "last": [round((day - UNIX) * 1440) for day in quarters[3]],
        })
    return {"meetings": meetings}


if __name__ == "__main__":
    data = build()
    with open(TARGET, "w", encoding="utf-8") as file:
        file.write('{"meetings": [\n' + ",\n".join(json.dumps(meeting, separators=(",", ":")) for meeting in data["meetings"]) + "\n]}\n")
    print(len(data["meetings"]), "meetings,", sum(len(meeting["at"]) == 3 for meeting in data["meetings"]), "of them threefold")

import json
import os
import unittest

import numpy as np

from astronomy import places
from astronomy.times import julian_day
from tools.build_slow_aspects import ASPECTS, STEP

DATA = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "frontend", "src", "data")
UNIX = 2440587.5


def _load(name):
    with open(os.path.join(DATA, name), encoding="utf-8") as file:
        return json.load(file)


class SlowAspectTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.pairs = _load("slow_aspects.json")

    def _at(self, pair, aspect, year):
        day = julian_day(year, 7, 1) - UNIX
        number = [name for name, *_ in ASPECTS].index(aspect)
        [row] = [row for row in self.pairs[pair] if row[0] == number and row[1] <= day <= row[1] + row[2]]
        return row

    def test_known_ages(self):
        """The years that the page and ARCHITECTURE.md tell, and Grof's 1960 to 1972."""
        for pair, aspect, year, first, last in (("Uranus-Pluto", "conjunction", 1966, 1960, 1972), ("Uranus-Neptune", "conjunction", 1993, 1985, 2001),
                                                ("Uranus-Pluto", "opposition", 1793, 1787, 1798), ("Neptune-Pluto", "sextile", 2000, 1941, 2040)):
            _, start, length, *_ = self._at(pair, aspect, year)
            self.assertTrue(julian_day(first, 1, 1) <= start + UNIX < julian_day(first + 1, 1, 1), pair)
            self.assertTrue(julian_day(last, 1, 1) <= start + length + UNIX < julian_day(last + 1, 1, 1), pair)

    def test_borders_and_exact_days_agree_with_the_calculation_of_the_site(self):
        for pair, rows in self.pairs.items():
            fast, slow = pair.split("-")
            some = rows[1:-1][::max(1, len(rows) // 60)]
            distance = lambda days: np.abs((places.ecliptic(fast, days)[:, 0] - places.ecliptic(slow, days)[:, 0] + 180) % 360 - 180)
            angle, orb = (np.array([ASPECTS[row[0]][i] for row in some]) for i in (1, 2))
            for days in ([row[1] for row in some], [row[1] + row[2] for row in some]):
                self.assertLess(np.abs(np.abs(distance(np.array(days) + UNIX) - angle) - orb).max(), 0.25 * STEP, pair)
            exact = [(row[1] + day + UNIX, ASPECTS[row[0]][1]) for row in some for day in row[3:]]
            self.assertLess(np.abs(distance(np.array([day for day, _ in exact])) - [angle for _, angle in exact]).max(), 0.01, pair)

    def test_same_conjunctions_as_in_the_table_of_meetings(self):
        meetings = {"Jupiter-Saturn": _load("great_conjunctions.json")["meetings"], **_load("planet_meetings.json")}
        for pair, rows in self.pairs.items():
            found = [row[1] + day for row in rows if row[0] == 0 for day in row[3:]]
            wanted = [minutes / 1440 for meeting in meetings[pair] for minutes in meeting["at"]]
            found = [day for day in found if wanted[0] - 1 < day < wanted[-1] + 1]
            self.assertEqual(len(found), len(wanted), pair)
            self.assertLess(np.abs(np.array(found) - wanted).max(), 0.02, pair)


if __name__ == "__main__":
    unittest.main()

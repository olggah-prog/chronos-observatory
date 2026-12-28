import json
import os
import unittest

import numpy as np

from astronomy import places
from astronomy.times import julian_day
from sky_engine import _zodiac_name

DATA = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "frontend", "src", "data", "great_conjunctions.json")


def _day(minutes):
    return np.asarray(minutes) / 1440.0 + 2440587.5


class GreatConjunctionTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        with open(DATA, encoding="utf-8") as file:
            cls.meetings = json.load(file)["meetings"]

    def _near(self, year, month, day):
        wanted = julian_day(year, month, day)
        return min(self.meetings, key=lambda meeting: abs(_day(meeting["at"][0]) - wanted))

    def test_known_conjunctions(self):
        """The one of 21 December 2020 was at 18:20 UTC in 0°29' of Aquarius, 0.1° apart; that of 7 BC was threefold, in Pisces."""
        last = self._near(2020, 12, 21)
        self.assertEqual(len(last["at"]), 1)
        self.assertAlmostEqual(_day(last["at"][0]), julian_day(2020, 12, 21, 18 + 20 / 60), delta=10 / 1440)
        self.assertAlmostEqual(last["tropical"][0], 300 + 29 / 60, delta=0.02)
        self.assertAlmostEqual(last["apart"][0], 0.1, delta=0.01)
        bethlehem = self._near(-6, 5, 27)
        self.assertEqual(len(bethlehem["at"]), 3)
        self.assertTrue(all(330 < longitude < 360 for longitude in bethlehem["tropical"]))

    def test_table_agrees_with_the_calculation_of_the_site(self):
        for phase, angle in (("at", 0), ("square", 90), ("opposition", 180), ("last", 270)):
            days = _day([minutes for meeting in self.meetings[::9] for minutes in meeting[phase]])
            jupiter, saturn = (places.ecliptic(name, days)[:, 0] for name in ("Jupiter", "Saturn"))
            self.assertLess(np.abs((jupiter - saturn - angle + 180) % 360 - 180).max(), 0.001)
        for zodiac in ("tropical", "sidereal"):
            days = _day([minutes for meeting in self.meetings[::9] for minutes in meeting["at"]])
            listed = [longitude for meeting in self.meetings[::9] for longitude in meeting[zodiac]]
            self.assertLess(np.abs(places.ecliptic("Jupiter", days, _zodiac_name(zodiac))[:, 0] - listed).max(), 0.002)

    def test_no_meeting_is_missing(self):
        years = np.diff([_day(meeting["at"][0]) for meeting in self.meetings]) / 365.2422
        self.assertGreater(years.min(), 18)
        self.assertLess(years.max(), 22)
        for meeting in self.meetings[:-1]:
            for phase in ("at", "square", "opposition", "last"):
                self.assertIn(len(meeting[phase]), (1, 3, 5))


if __name__ == "__main__":
    unittest.main()

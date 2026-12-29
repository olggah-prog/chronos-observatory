import json
import os
import unittest

import numpy as np

from astronomy import places
from astronomy.times import julian_day
from sky_engine import _zodiac_name

DATA = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "frontend", "src", "data")


def _day(minutes):
    return np.asarray(minutes) / 1440.0 + 2440587.5


class GreatConjunctionTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        with open(os.path.join(DATA, "great_conjunctions.json"), encoding="utf-8") as file:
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


class SlowPairTests(unittest.TestCase):
    """The other pairs of Jupiter, Saturn, Uranus, Neptune and Pluto."""

    @classmethod
    def setUpClass(cls):
        with open(os.path.join(DATA, "planet_meetings.json"), encoding="utf-8") as file:
            cls.pairs = json.load(file)

    def test_known_conjunctions(self):
        """Dates that every ephemeris has, in UTC."""
        for pair, dates in {
            "Neptune-Pluto": [(1891, 8, 2), (1891, 11, 5), (1892, 4, 30)],
            "Uranus-Pluto": [(1965, 10, 9), (1966, 4, 4), (1966, 6, 30)],
            "Uranus-Neptune": [(1993, 2, 2), (1993, 8, 20), (1993, 10, 24)],
            "Saturn-Uranus": [(1988, 2, 13), (1988, 6, 26), (1988, 10, 18)],
            "Saturn-Pluto": [(2020, 1, 12)],
            "Saturn-Neptune": [(2026, 2, 20)],
            "Jupiter-Neptune": [(2022, 4, 12)],
            "Jupiter-Uranus": [(2024, 4, 21)],
            "Jupiter-Pluto": [(2020, 4, 5), (2020, 6, 30), (2020, 11, 12)],
        }.items():
            wanted = [julian_day(*date, 12) for date in dates]
            meeting = min(self.pairs[pair], key=lambda meeting: abs(_day(meeting["at"][0]) - wanted[0]))
            self.assertEqual(len(meeting["at"]), len(dates), pair)
            self.assertLess(np.abs(_day(meeting["at"]) - wanted).max(), 1.5, pair)

    def test_table_agrees_with_the_calculation_of_the_site(self):
        for pair, meetings in self.pairs.items():
            names, some = pair.split("-"), meetings[::max(1, len(meetings) // 20)]
            for phase, angle in (("at", 0), ("square", 90), ("opposition", 180), ("last", 270)):
                days = _day([minutes for meeting in some for minutes in meeting[phase]])
                fast, slow = (places.ecliptic(name, days)[:, 0] for name in names)
                self.assertLess(np.abs((fast - slow - angle + 180) % 360 - 180).max(), 0.001, pair)
            for zodiac in ("tropical", "sidereal"):
                days = _day([minutes for meeting in some for minutes in meeting["at"]])
                listed = np.array([longitude for meeting in some for longitude in meeting[zodiac]])
                self.assertLess(np.abs((places.ecliptic(names[0], days, _zodiac_name(zodiac))[:, 0] - listed + 180) % 360 - 180).max(), 0.002, pair)

    def test_no_meeting_is_missing_and_phases_come_in_order(self):
        """The years between two meetings, at least and at most, which the page tells too."""
        for pair, (least, most) in {
            "Jupiter-Uranus": (13, 15), "Jupiter-Neptune": (12, 14), "Jupiter-Pluto": (11, 14), "Saturn-Uranus": (42, 49), "Saturn-Neptune": (34, 38),
            "Saturn-Pluto": (31, 39), "Uranus-Neptune": (170, 173), "Uranus-Pluto": (110, 144), "Neptune-Pluto": (492, 497),
        }.items():
            meetings = self.pairs[pair]
            years = np.diff([np.median(meeting["at"]) for meeting in meetings]) / 1440 / 365.2422
            self.assertGreater(years.min(), least, pair)
            self.assertLess(years.max(), most, pair)
            times = [minutes for meeting in meetings for phase in ("at", "square", "opposition", "last") for minutes in meeting[phase]]
            self.assertEqual(times, sorted(times), pair)

    def test_neptune_and_pluto_meet_in_the_same_part_of_the_sky(self):
        """The page says that they always meet in the sidereal Taurus."""
        self.assertTrue(all(30 < longitude < 60 for meeting in self.pairs["Neptune-Pluto"] for longitude in meeting["sidereal"]))


if __name__ == "__main__":
    unittest.main()

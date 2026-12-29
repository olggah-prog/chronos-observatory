import unittest

import numpy as np

from astronomy import places
from main import life_periods
from moments import Moment
from periods import ANGLES, ASPECTS, ORB, _birth_places, _periods_of, list_periods
from returns import list_returns
from sky_engine import _zodiac_name, get_cosmogram_snapshot

BIRTH = Moment.parse("1984-03-14T10:50:00+00:00")
START, END = Moment.parse("2010-01-01T00:00:00+00:00"), Moment.parse("2030-01-01T00:00:00+00:00")
PLACE = 54.35, 18.65


def day(text):
    return Moment.parse(text).julian_day


def off(body, when, place, aspect, frame):
    """How far the body is from the nearest exact place of the aspect."""
    apart = abs((places.ecliptic(body, when, frame)[0] - place + 180.0) % 360.0 - 180.0)
    return abs(apart - abs(ASPECTS[aspect][0]))


class PeriodTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.found = {zodiac: list_periods(BIRTH, START, END, *PLACE, zodiac=zodiac) for zodiac in ("sidereal", "tropical")}

    def test_edges_and_passes(self):
        for zodiac, found in self.found.items():
            frame = _zodiac_name(zodiac)
            points = _birth_places(BIRTH, *PLACE, frame, True)
            for item in found:
                place = points[item["point"]]
                for visit in item["visits"]:
                    for edge in visit:
                        self.assertAlmostEqual(off(item["body"], day(edge), place, item["aspect"], frame), ORB, delta=0.001)
                for when in item["passes"]:
                    self.assertLess(off(item["body"], day(when), place, item["aspect"], frame), 0.001)
                self.assertEqual(len(item["passes"]) == 0, item["nearest"] is not None)
                self.assertEqual(len(item["passes"]) % 2 if item["passes"] else 0, 1 if item["passes"] else 0)

    def test_no_day_is_missed(self):
        """Compared with a look at every fifth day."""
        days = np.arange(START.julian_day, END.julian_day, 5.0)
        frame = _zodiac_name("sidereal")
        points = _birth_places(BIRTH, *PLACE, frame, True)
        for body in ("Saturn", "Uranus", "Neptune", "Pluto"):
            along = places.ecliptic(body, days, frame)[:, 0]
            for point, place in points.items():
                for aspect, (angle, *_) in ASPECTS.items():
                    if point in ANGLES and aspect != "conjunction":
                        continue
                    apart = np.abs((along - place + 180.0) % 360.0 - 180.0)
                    inside = np.abs(apart - angle) < ORB
                    listed = np.zeros(len(days), bool)
                    for item in self.found["sidereal"]:
                        if (item["body"], item["point"], item["aspect"]) == (body, point, aspect):
                            for begin, end in item["visits"]:
                                listed |= (days > day(begin)) & (days < day(end))
                    self.assertTrue(np.array_equal(inside, listed), (body, point, aspect))

    def test_the_saturn_return_is_the_same_as_in_the_returns(self):
        for zodiac, found in self.found.items():
            passes = [when for item in found if (item["body"], item["point"], item["aspect"]) == ("Saturn", "Saturn", "conjunction") for when in item["passes"]]
            returns = [item["exact_utc"] for item in list_returns(BIRTH, "Saturn", START, END, zodiac)]
            self.assertTrue(returns)
            self.assertEqual(len(passes), len(returns))
            for one, other in zip(passes, returns):
                self.assertLess(abs(day(one) - day(other)), 0.0011)

    def test_the_places_are_those_of_the_chart(self):
        for zodiac in ("sidereal", "tropical"):
            chart = get_cosmogram_snapshot(BIRTH, *PLACE, house_system="W", zodiac=zodiac)
            known = {planet["name"]: planet["longitude"] for planet in chart["planets"]} | {name.upper(): place for name, place in chart["angles"].items()}
            for point, place in _birth_places(BIRTH, *PLACE, _zodiac_name(zodiac), True).items():
                self.assertAlmostEqual(place, known[point], delta=0.0001)

    def test_without_the_hour_or_the_place(self):
        self.assertFalse({"Moon", *ANGLES} & {item["point"] for item in list_periods(BIRTH, START, END, *PLACE, has_time=False)})
        points = {item["point"] for item in list_periods(BIRTH, START, END)}
        self.assertIn("Moon", points)
        self.assertFalse({*ANGLES} & points)

    def test_around_the_birth(self):
        found = list_periods(BIRTH, BIRTH, Moment.parse("1987-01-01T00:00:00+00:00"), *PLACE)
        self.assertTrue(any(item["from_birth"] for item in found))
        for item in found:
            self.assertGreaterEqual(day(item["visits"][0][0]), BIRTH.julian_day - 0.001)
            self.assertFalse(item["body"] == item["point"] and item["aspect"] == "conjunction")
        self.assertEqual(list_periods(BIRTH, Moment.parse("1950-01-01T00:00:00+00:00"), Moment.parse("1960-01-01T00:00:00+00:00")), [])

    def test_ages(self):
        """Those that the page tells, see OWN in frontend/src/utils/periods.js."""
        frame = _zodiac_name("sidereal")

        def age(year, body, angle, after):
            born = day(f"{year}-06-14T12:00:00+00:00")
            place = (places.ecliptic(body, born, frame)[0] + angle) % 360.0
            return (_periods_of(body, [(body, "", place)], born + (after - 9) * 365.25, born + (after + 9) * 365.25, frame)[0]["visits"][0][0] - born) / 365.25

        for body, angle, about, within in (
            ("Saturn", 0, 29, 1.5), ("Saturn", 0, 58, 1.5), ("Saturn", 0, 88, 1.5), ("Saturn", 180, 14, 1.5), ("Saturn", 180, 44, 1.5), ("Saturn", 180, 73, 1.5),
            ("Uranus", 180, 41.5, 3.5), ("Uranus", 90, 20, 3.1), ("Uranus", -90, 62, 2.5), ("Uranus", 0, 84, 1.6), ("Neptune", 90, 40, 1), ("Neptune", 180, 81, 1.2),
        ):
            for year in (1900, 1940, 1965, 1985, 2000):
                self.assertAlmostEqual(age(year, body, angle, about), about, delta=within, msg=(body, angle, year))
        self.assertAlmostEqual(age(1970, "Pluto", 90, 35), 35, delta=1.5)
        self.assertGreater(age(1900, "Pluto", 90, 64), 60)

    def test_far_years(self):
        self.assertTrue(list_periods(Moment.parse("-003999-06-01T12:00:00+00:00"), Moment.parse("-003999-06-01T12:00:00+00:00"), Moment.parse("-003980-06-01T12:00:00+00:00"), *PLACE))
        self.assertTrue(list_periods(Moment.parse("2980-06-01T12:00:00+00:00"), Moment.parse("2981-06-01T12:00:00+00:00"), Moment.parse("2999-12-01T12:00:00+00:00"), *PLACE))

    def test_api(self):
        answer = life_periods(BIRTH.isoformat(), START.isoformat(), END.isoformat(), *PLACE, "sidereal", True)
        self.assertEqual(answer["periods"], self.found["sidereal"])


if __name__ == "__main__":
    unittest.main()

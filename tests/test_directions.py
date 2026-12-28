import unittest

from fastapi import HTTPException

from astronomy.houses import angles_of_place, ascendant_of
from directions import YEAR, directed_chart, progressed_moment, solar_arc
from main import cosmogram
from moments import Moment

BORN = "1879-03-14T10:50:00+00:00"
BIRTH = Moment.parse(BORN)  # Albert Einstein, Ulm
LATER = Moment.parse("1921-11-09T12:00:00+00:00")
ULM = (48.4, 9.99)


def apart(first, second):
    return abs((first - second + 180.0) % 360.0 - 180.0)


def ask(dt="1921-11-09T12:00:00+00:00", **more):
    """The answer of /api/cosmogram for the place of birth."""
    usual = {"house_system": "P", "zodiac": "sidereal", "body": None, "turn": 0.0, "keep_horizon": False, "birth": None, "directed": None}
    return cosmogram(dt=dt, lat=ULM[0], lon=ULM[1], **{**usual, **more})


def by_name(items):
    return {item["name"]: item["longitude"] for item in items}


class DirectionsTests(unittest.TestCase):
    # Worked out by another program from the same definitions.
    def test_progressions(self):
        chart = directed_chart(BIRTH, LATER, "progressions", *ULM, "tropical")
        found = by_name(chart["planets"] + chart["angles"])
        for name, expected in {"Sun": 35.4866, "Moon": 85.1422, "Mercury": 21.8161, "Progressed ASC": 131.2175, "Progressed MC": 24.8080}.items():
            self.assertLess(apart(found[name], expected), 0.002, name)
        self.assertTrue(next(body for body in chart["planets"] if body["name"] == "Mercury")["retrograde"])

    def test_solar_arc_moves_everything_equally(self):
        for zodiac in ("sidereal", "tropical"):
            start = directed_chart(BIRTH, BIRTH, "solar_arc", *ULM, zodiac)
            later = directed_chart(BIRTH, LATER, "solar_arc", *ULM, zodiac)
            before, after = by_name(start["planets"] + start["angles"]), by_name(later["planets"] + later["angles"])
            for name in before:
                self.assertLess(apart(after[name], before[name] + later["arc"]), 1e-5, name)
        self.assertAlmostEqual(later["arc"], 41.979, 2)

    def test_at_birth_it_is_the_birth_chart(self):
        for kind in ("progressions", "solar_arc"):
            chart = ask(BORN, birth=BORN, directed=kind)
            self.assertEqual(by_name(chart["planets"]), by_name(chart["directed"]["planets"]))
            for item, angle in zip(chart["directed"]["angles"], ("asc", "mc")):
                self.assertLess(apart(item["longitude"], chart["angles"][angle]), 1e-5)

    def test_arc_before_birth_and_after_more_than_a_circle(self):
        for years in (-30, 90, 400, 800):
            arc = solar_arc(BIRTH, progressed_moment(BIRTH, Moment.nearest_minute(BIRTH.julian_day + years * YEAR)))
            self.assertLess(abs(arc - years * 360.0 / YEAR), 4.0)

    def test_ascendant_of_midheaven(self):
        for latitude in (-60.0, 0.0, 48.4, 75.0):
            for hour in range(0, 24, 5):
                asc, mc, _, _, tilt = angles_of_place(BIRTH.julian_day + hour / 24, latitude, 10.0)
                self.assertLess(apart(ascendant_of(mc, latitude, tilt), asc), 1e-6)

    def test_pulling_a_planet(self):
        for kind, body in (("progressions", "Moon"), ("progressions", "Mars"), ("solar_arc", "Saturn")):
            before = ask(birth=BORN, directed=kind)
            after = ask(birth=BORN, directed=kind, body=body, turn=5.0)
            moved = by_name(after["directed"]["planets"])[body] - by_name(before["directed"]["planets"])[body]
            self.assertLess(apart(moved, 5.0), 0.02, body)

    def test_refuses_what_it_cannot_answer(self):
        for more in ({"birth": BORN}, {"directed": "progressions"}, {"birth": BORN, "directed": "other"},
                     {"birth": BORN, "directed": "progressions", "body": "Neptune", "turn": 90.0}):
            with self.assertRaises(HTTPException, msg=more) as refused:
                ask(**more)
            self.assertEqual(refused.exception.status_code, 422)


if __name__ == "__main__":
    unittest.main()

import json
import math
import os
import unittest
from datetime import datetime, timedelta, timezone

from astronomy import frames, stars
from astronomy.times import terrestrial
from moments import Moment
from real_sky import equator_of_date, real_sky
from sky_engine import LAST_MOMENT


def direction(ra, dec):
    ra, dec = math.radians(ra), math.radians(dec)
    return [math.cos(dec) * math.cos(ra), math.cos(dec) * math.sin(ra), math.sin(dec)]


def apart(a, b):
    cos = sum(x * y for x, y in zip(a, b)) / math.sqrt(sum(x * x for x in a) * sum(y * y for y in b))
    return math.degrees(math.acos(max(-1.0, min(1.0, cos))))


class RealSkyTests(unittest.TestCase):
    MOMENTS = [
        Moment.of(datetime(2026, 8, 12, 0, tzinfo=timezone.utc)),
        Moment.of(datetime(1066, 4, 20, 0, tzinfo=timezone.utc)),
        Moment.parse("-002999-06-01T00:00:00+00:00"),
    ]

    def test_stars_are_carried_to_the_equator_of_the_date(self):
        for moment in self.MOMENTS:
            jd = moment.julian_day
            matrix = equator_of_date(jd)
            for star in ("Vega", "Spica", "Polaris"):
                with self.subTest(moment=moment.isoformat(), star=star):
                    old = frames.turn(frames.to_equator_j2000(), stars.vectors((star,), float(terrestrial(jd))))[0]
                    new = direction(*stars.equatorial((star,), jd)[0][:2])
                    turned = [sum(m * v for m, v in zip(row, old)) for row in matrix]
                    self.assertLess(apart(turned, new), 0.001)

    def test_a_place_on_the_earth_sees_what_jpl_says(self):
        latitude, longitude = 52.23, 21.01
        with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "data", "horizons_planets.json"), encoding="utf-8") as file:
            rows = json.load(file)["altitudes"]
        for row in rows:
            with self.subTest(row=row):
                step = real_sky(Moment.parse(row["moment"]))["steps"][row["hour"]]
                x, y, z = step["places"][row["body"]]
                hour_angle = math.radians(step["sidereal"] + longitude) - math.atan2(y, x)
                dec, lat = math.atan2(z, math.hypot(x, y)), math.radians(latitude)
                altitude = math.degrees(math.asin(math.sin(dec) * math.sin(lat) + math.cos(dec) * math.cos(lat) * math.cos(hour_angle)))
                # Horizons sees it from the surface of the Earth, and its sidereal time is made for our own age.
                self.assertAlmostEqual(altitude, row["altitude"], delta=0.01 if row["moment"].startswith("2") else 0.1)

    def test_the_day_is_whole(self):
        sky = real_sky(self.MOMENTS[0])
        self.assertEqual(len(sky["steps"]), 25)
        self.assertEqual(Moment.parse(sky["end_utc"]) - Moment.parse(sky["start_utc"]), timedelta(days=1))
        self.assertAlmostEqual(sky["steps"][-1]["sidereal"] - sky["steps"][0]["sidereal"], 360.9856, delta=0.001)

    def test_only_bright_comets_are_there(self):
        self.assertEqual(real_sky(datetime(2015, 6, 1, tzinfo=timezone.utc))["comets"], [])
        self.assertIn("1P", [comet["id"] for comet in real_sky(self.MOMENTS[1])["comets"]])

    def test_reaches_to_the_end_of_the_calendar(self):
        self.assertEqual(len(real_sky(LAST_MOMENT)["steps"]), 25)


if __name__ == "__main__":
    unittest.main()

"""Our own calculation is compared with JPL Horizons, with NASA's catalogues and with values that are fixed by definition."""
import json
import math
import os
import unittest

import numpy as np

from astronomy import eclipses, ephemeris, frames, houses, places, seasons, stars, times
from astronomy.times import GREGORIAN, JULIAN, calendar_date, julian_day

HERE = os.path.dirname(os.path.abspath(__file__))


def seconds_of_arc(a, b):
    return abs((a - b + 180.0) % 360.0 - 180.0) * 3600.0


class HorizonsTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        with open(os.path.join(HERE, "data", "horizons_planets.json"), encoding="utf-8") as file:
            cls.rows = json.load(file)["places"]

    def test_our_data_are_those_of_jpl_in_all_years(self):
        self.assertEqual({row["body"] for row in self.rows}, set(places.BODIES))
        for row in self.rows:
            with self.subTest(body=row["body"], jd_tt=row["jd_tt"]):
                day = np.array([row["jd_tt"]])
                delay = 0.0
                for _ in range(4):
                    way = ephemeris.barycentric(row["body"], day - delay) - ephemeris.barycentric("Earth", day)
                    delay = np.linalg.norm(way, axis=1) / places.LIGHT
                right_ascension, declination, distance = (float(value[0]) for value in frames.angles(way))
                self.assertLess(seconds_of_arc(right_ascension, row["ra"]) * math.cos(math.radians(declination)), 0.005)
                self.assertLess(seconds_of_arc(declination, row["dec"]), 0.005)
                self.assertAlmostEqual(distance / places.AU, row["au"], delta=1e-7)

    def test_the_place_on_the_ecliptic(self):
        for row in self.rows:
            years = abs(row["jd_tt"] - 2451545.0) / 365.25
            # Horizons keeps to a precession made for our own age, so farther away all its bodies are off by the same angle.
            allowed = 0.06 if years < 50 else 1.0 if years < 400 else 3.5 if years < 1100 else 25.0
            with self.subTest(body=row["body"], jd_tt=row["jd_tt"]):
                longitude, latitude, *_ = places.ecliptic_tt(row["body"], np.array([row["jd_tt"]]))[0]
                self.assertLess(seconds_of_arc(longitude, row["apparent_longitude"]) * math.cos(math.radians(latitude)), allowed)
                self.assertLess(seconds_of_arc(latitude, row["apparent_latitude"]), allowed)

    def test_many_days_at_once_are_the_same_as_one_by_one(self):
        days = julian_day(2026, 1, 1) + np.arange(5) * 40.3
        for name in ("Moon", "Mars"):
            for row, day in zip(places.equatorial(name, days), days):
                for a, b in zip(row, places.equatorial(name, float(day))):
                    self.assertAlmostEqual(a, b, places=8)

    def test_there_are_no_places_beyond_the_data(self):
        for day in (ephemeris.LAST_DAY + 1000.0, julian_day(-4100, 1, 1)):
            with self.assertRaises(ephemeris.OutOfData):
                places.ecliptic("Mars", day)


class TimeTests(unittest.TestCase):
    def test_calendars(self):
        self.assertEqual(julian_day(2000, 1, 1, 12.0), 2451545.0)
        self.assertEqual(julian_day(-4712, 1, 1, 12.0, JULIAN), 0.0)
        self.assertEqual(julian_day(1582, 10, 15), julian_day(1582, 10, 4, 0.0, JULIAN) + 1)
        for calendar in (JULIAN, GREGORIAN):
            for day in np.arange(260000.5, 2817000.0, 9973.0):
                year, month, number, hour = calendar_date(float(day), calendar)
                self.assertEqual(julian_day(year, month, number, hour, calendar), day)

    def test_the_slowing_of_the_earth(self):
        # Morrison, Stephenson, Hohenkerk and Zawilski (2021) for the past; the IERS for our time.
        for year, seconds, allowed in ((-500, 16800, 300), (0, 10440, 200), (1000, 1650, 100), (1900, -2.0, 1.5), (2000, 63.83, 0.05), (2020, 69.36, 0.05)):
            with self.subTest(year=year):
                self.assertAlmostEqual(float(times.delta_t(julian_day(year, 1, 1))) * 86400, seconds, delta=allowed)

    def test_there_and_back(self):
        for year in (-3999, 1, 2026, 2999):
            day = julian_day(year, 3, 3)
            self.assertAlmostEqual(float(times.universal(times.terrestrial(day))), day, places=8)

    def test_sidereal_time(self):
        # Meeus, Astronomical Algorithms, example 12.a: 10 April 1987, 0h, apparent 13h10m46.1351s.
        day = julian_day(1987, 4, 10)
        found = float(times.sidereal_angle(day, frames.nutation(float(times.terrestrial(day)))))
        self.assertLess(seconds_of_arc(found, 15 * (13 + 10 / 60 + 46.1351 / 3600)), 0.3)


class HouseTests(unittest.TestCase):
    DAY = julian_day(1990, 5, 20, 12.5)

    def test_opposite_houses_and_angles(self):
        for system in "PKRCAW":
            for latitude in (54.35, 0.0, -40.0):
                with self.subTest(system=system, latitude=latitude):
                    cusps, asc, mc, _ = houses.houses(self.DAY, latitude, 18.65, system)
                    for first, second in zip(cusps[:6], cusps[6:]):
                        self.assertAlmostEqual((second - first) % 360.0, 180.0, places=6)
                    if system in "PKRC":
                        self.assertAlmostEqual(cusps[0], asc, places=6)
                        self.assertAlmostEqual(cusps[9], mc, places=6)
                    self.assertTrue(all(0 < (b - a) % 360.0 < 180 for a, b in zip(cusps, cusps[1:])))

    def test_the_cusps_of_placidus_divide_the_time_above_the_horizon(self):
        # A point on the 11th cusp has a third of the way from the meridian back to its rising behind it, one on the 12th two thirds.
        latitude = 54.35
        cusps, *_ = houses.houses(self.DAY, latitude, 18.65, "P")
        jd_tt = float(times.terrestrial(self.DAY))
        turned = float(times.sidereal_angle(self.DAY, frames.nutation(jd_tt))) + 18.65
        to_equator = frames.to_equator(jd_tt) @ frames.to_ecliptic(jd_tt).T
        for cusp, part in ((cusps[10], 1 / 3), (cusps[11], 2 / 3)):
            right_ascension, declination, _ = frames.angles(frames.turn(to_equator, frames.direction(cusp, 0.0)))
            half_day = math.degrees(math.acos(-math.tan(math.radians(latitude)) * math.tan(math.radians(float(declination)))))
            self.assertAlmostEqual((float(right_ascension) - turned) % 360.0, half_day * part, places=4)


class EclipseTests(unittest.TestCase):
    # The greatest eclipse in Terrestrial Time, from NASA's catalogues of F. Espenak.
    KNOWN = (
        ("Sun", (1999, 8, 11), "total", 11 + 4 / 60 + 9 / 3600), ("Sun", (2023, 10, 14), "annular", 18 + 0 / 60 + 41 / 3600),
        ("Sun", (2024, 4, 8), "total", 18 + 18 / 60 + 29 / 3600), ("Sun", (2026, 8, 12), "total", 17 + 47 / 60 + 6 / 3600),
        ("Moon", (2018, 7, 27), "total", 20 + 22 / 60 + 54 / 3600), ("Moon", (2025, 9, 7), "total", 18 + 12 / 60 + 58 / 3600),
    )

    def test_known_ones(self):
        for body, date, kind, hour in self.KNOWN:
            with self.subTest(body=body, date=date):
                found = eclipses.next_eclipse(body, julian_day(*date) - 3)
                self.assertEqual(found.kind, kind)
                self.assertAlmostEqual(float(times.terrestrial(found.greatest)), julian_day(*date, hour), delta=20 / 86400)


class SeasonAndStarTests(unittest.TestCase):
    def test_equinoxes_and_solstices(self):
        # Meeus, Astronomical Algorithms, table 27.E: Terrestrial Time.
        for longitude, date, hour in ((0, (2000, 3, 20), 7 + 36 / 60 + 19 / 3600), (90, (2000, 6, 21), 1 + 48 / 60 + 46 / 3600),
                                      (180, (1996, 9, 22), 18 + 1 / 60 + 8 / 3600), (270, (2005, 12, 21), 18 + 36 / 60 + 1 / 3600)):
            with self.subTest(longitude=longitude, date=date):
                found = seasons.sun_after(longitude, julian_day(*date) - 20)
                self.assertAlmostEqual(float(times.terrestrial(found)), julian_day(*date, hour), delta=5 / 86400)

    def test_stars_go_their_own_way(self):
        # The own motion of Sirius is large: 1.34 seconds of arc a year.
        now, then = (stars.vectors(("Sirius",), 2451545.0 + years * 365.25, apparent=False)[0] for years in (0, -4000))
        apart = math.degrees(math.acos(now @ then / np.linalg.norm(now) / np.linalg.norm(then)))
        self.assertAlmostEqual(apart, 4000 * 1.34 / 3600, delta=0.03)


if __name__ == "__main__":
    unittest.main()

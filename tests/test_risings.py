import math
import statistics
import unittest
from pathlib import Path

from astronomy import frames, houses
from astronomy.times import JULIAN, julian_day, sidereal_angle, terrestrial
from astronomy.visibility import Twilights
from moments import Moment
from risings import (
    ANGLES, HELIACAL_EVENTS, PARAN_ORB, SUN_HORIZON, _angle_at, _crossings, _planet_place, _star_place, heliacal_left_out, list_parans, list_risings,
)
from sky_engine import get_cosmogram_snapshot

WARSAW = (52.23, 21.01)


def moment(text):
    return Moment.parse(text + "T00:00:00+00:00")


def turned(jd, lon):
    return float(sidereal_angle(jd, frames.nutation(float(terrestrial(jd))))) + lon


def julian(year, month, day):
    return Moment.nearest_minute(julian_day(year, month, day, 0.0, JULIAN))


class CrossingTests(unittest.TestCase):
    # Minutes after midnight UTC of 10 March 2026 in Warsaw, without the air and for the middle of the body, from Swiss Ephemeris 2.10,
    # which the site used before.
    KNOWN = {"Sun": (307.53, 646.2, 985.82, 1366.07), "Mars": (291.56, 596.94, 903.0, 1316.46), "Pluto": (248.73, 476.42, 704.12, 1194.51)}

    def test_rising_and_setting_agree_with_another_calculation(self):
        start = moment("2026-03-10").julian_day
        for name, minutes in self.KNOWN.items():
            place = _planet_place(name, start, start + 1.1)
            for angle, expected in zip(ANGLES, minutes):
                found = _crossings(place, angle, start, start + 1.1, *WARSAW)[0]
                self.assertAlmostEqual((found - start) * 1440, expected, delta=5 / 60, msg=(name, angle))
                right_ascension, declination = place(found)
                height = houses.horizontal(right_ascension, declination, WARSAW[0], turned(found, WARSAW[1]))[1]
                if angle in ("ASC", "DSC"):
                    self.assertAlmostEqual(height, 0, delta=0.001)

    def test_every_crossing_of_the_moon_is_found_once(self):
        start = moment("2026-03-01").julian_day
        times = _crossings(_planet_place("Moon", start, start + 28), "MC", start, start + 28, *WARSAW)
        self.assertEqual(len(times), 27)
        self.assertTrue(all(1.0 < b - a < 1.1 for a, b in zip(times, times[1:])))

    def test_sun_on_the_horizon_is_on_the_ascendant_of_the_chart(self):
        start = moment("2026-03-10").julian_day
        sunrise = Moment.nearest_minute(_crossings(_planet_place("Sun", start, start + 1), "ASC", start, start + 1, *WARSAW)[0])
        chart = get_cosmogram_snapshot(sunrise, *WARSAW)
        self.assertAlmostEqual(chart["planets"][0]["longitude"], chart["angles"]["asc"], delta=0.3)


class ParanTests(unittest.TestCase):
    def test_both_bodies_stand_on_their_angles(self):
        start, end = moment("2026-12-26"), moment("2026-12-27")
        parans = list_parans(start, end, *WARSAW)
        self.assertGreater(len(parans), 5)
        for paran in parans:
            when = Moment.parse(paran["middle_utc"])
            self.assertTrue(start <= when <= end)
            self.assertLessEqual(paran["orb"], PARAN_ORB)
            for name, angle in ((paran["body1"], paran["angle1"]), (paran["body2"], paran["angle2"])):
                self.assertIn(angle, ANGLES)
                place = (_star_place(name, when.julian_day) if paran["star"] and name == paran["body2"] else _planet_place(name, start.julian_day, end.julian_day))(when.julian_day)
                hour_angle = (turned(when.julian_day, WARSAW[1]) - _angle_at(angle, place, WARSAW[0], 0.0) + 180) % 360 - 180
                self.assertLess(abs(hour_angle), PARAN_ORB / 2 + 0.15)  # the moment is to the minute

    def test_a_close_conjunction_of_planets_is_a_paran(self):
        # The great conjunction of 21 December 2020, a tenth of a degree apart.
        pairs = {(p["body1"], p["angle1"], p["body2"], p["angle2"]) for p in list_parans(moment("2020-12-21"), moment("2020-12-22"), *WARSAW)}
        self.assertTrue({("Jupiter", angle, "Saturn", angle) for angle in ANGLES} <= pairs)

    def test_works_at_the_pole_and_in_old_times(self):
        for paran in list_parans(moment("2026-12-26"), moment("2026-12-27"), 90.0, 0.0):
            self.assertIn(paran["angle1"], ("MC", "IC"))
        self.assertTrue(list_parans(julian(-3500, 3, 1), julian(-3500, 3, 2), 32.5, 44.4))

    def test_rejects_wrong_places_and_long_times(self):
        with self.assertRaises(ValueError):
            list_parans(moment("2026-12-26"), moment("2026-12-27"), 91.0, 0.0)
        with self.assertRaises(ValueError):
            list_parans(moment("2026-12-01"), moment("2026-12-27"), *WARSAW)


class RisingTests(unittest.TestCase):
    def find(self, risings, body, kind):
        return [Moment.parse(r["utc"]) for r in risings if r["body"] == body and r["kind"] == kind]

    def test_sirius_in_egypt_in_the_year_139(self):
        # Censorinus gives 20 July 139 for the rising of the Dog Star in Egypt, from which the Sothic cycle is counted.
        rising, = self.find(list_risings(julian(139, 1, 1), julian(140, 1, 1), 29.85, 31.25), "Sirius", "heliacal_rising")
        self.assertLessEqual(abs(rising.julian_day - julian(139, 7, 20).julian_day), 3)

    def test_sightings_of_the_babylonians(self):
        apart = []
        for line in (Path(__file__).parent / "data" / "babylonian_diaries.tsv").read_text().splitlines():
            if line.startswith("#"):
                continue
            _, body, kind, day, lat, lon = line.split("\t")
            day, lat, lon = int(day), float(lat), float(lon)
            morning, appears = HELIACAL_EVENTS[kind]
            found = Twilights(day - 60, day + 60, lat, lon).turning_points(body, body == "Sirius", morning, appears)
            # A last appearance is dated by the first day without the body.
            apart.append(min((abs(day - (not appears) - math.floor(jd + lon / 360 + 0.5)) for jd in found), default=99))
        self.assertEqual(len(apart), 189)
        self.assertLessEqual(statistics.median(apart), 2)
        self.assertGreater(sum(days <= 7 for days in apart) / len(apart), 0.9)

    def test_a_year_in_warsaw(self):
        risings = list_risings(moment("2026-01-01"), moment("2027-01-01"), *WARSAW)
        self.assertEqual(risings, sorted(risings, key=lambda r: Moment.parse(r["utc"])))
        # Not to be seen between the last evening and the first morning, around the conjunction with the Sun in August.
        evening, = self.find(risings, "Regulus", "heliacal_setting")
        morning, = self.find(risings, "Regulus", "heliacal_rising")
        self.assertTrue(evening < moment("2026-08-23") < morning)
        # Saturn is opposite the Sun on 4 October 2026.
        for kind in ("acronychal_rising", "acronychal_setting"):
            day, = self.find(risings, "Saturn", kind)
            self.assertLess(abs(day.julian_day - moment("2026-10-04").julian_day), 6)
        self.assertFalse(self.find(risings, "Venus", "acronychal_rising"))
        # Capella never sets there.
        self.assertFalse([r for r in risings if r["body"] == "Capella"])

    def test_acronychal_rising_is_at_sunset(self):
        for r in list_risings(moment("2026-01-01"), moment("2027-01-01"), 38.0, 23.7):
            if r["kind"] != "acronychal_rising":
                continue
            jd = Moment.parse(r["utc"]).julian_day
            sunset, = _crossings(_planet_place("Sun", jd - 1, jd + 1), "DSC", jd - 0.4, jd + 0.4, 38.0, 23.7, SUN_HORIZON)
            self.assertLess(abs(sunset - jd) * 1440, 1)
            place = _star_place(r["body"], jd) if r["star"] else _planet_place(r["body"], jd - 1, jd + 1)
            rises, = _crossings(place, "ASC", jd - 0.4, jd + 0.4, 38.0, 23.7, -34 / 60)
            self.assertLess(abs(rises - jd) * 1440, 5, r["body"])

    def test_near_the_pole(self):
        self.assertEqual([heliacal_left_out(lat) for lat in (52.2, 64.1, -78.0)], ["", "Mercury", "all"])
        kinds = {r["kind"] for r in list_risings(moment("2026-01-01"), moment("2027-01-01"), 78.0, 16.0)}
        self.assertTrue(kinds <= {"acronychal_rising", "acronychal_setting"})

    def test_rejects_long_times(self):
        with self.assertRaises(ValueError):
            list_risings(moment("2026-01-01"), moment("2028-01-01"), *WARSAW)


if __name__ == "__main__":
    unittest.main()

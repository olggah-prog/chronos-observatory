import math
import re
import unittest
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from pathlib import Path

from astronomy.houses import horizontal
from astronomy.frames import angles, direction, nutation, to_ecliptic, to_equator, turn
from astronomy.times import JULIAN, julian_day, sidereal_angle, terrestrial, universal
from eclipse_earth import EARTH_RADII_PER_AU, eclipse_on_earth
from moments import Moment, parse_local
from sky_engine import (
    BODY_MOTION,
    COSMOGRAM_STARS,
    MORE_STARS,
    _get_declination_aspects,
    _get_major_aspects,
    _get_minor_aspects,
    _get_point_conjunctions,
    _get_star_conjunctions,
    _house_number,
    find_eclipse,
    find_season,
    get_cosmogram_snapshot,
    list_eclipses,
    moment_when_moved,
)


def julian(year, month, day):
    """Midnight UTC of a day in the Julian calendar; the year 0 is 1 BC."""
    return Moment.nearest_minute(julian_day(year, month, day, 0.0, JULIAN))


class AncientTests(unittest.TestCase):
    # Julian date, kind and Terrestrial Time of the greatest eclipse, from NASA's Five Millennium
    # Catalog of Solar Eclipses. The first is the eclipse in the Assyrian chronicles.
    ECLIPSES = (
        ((-762, 6, 15), "total", 14 + 7 / 60 + 32 / 3600),
        ((-761, 11, 29), "annular", 6 + 36 / 60),
        ((-1999, 6, 12), "total", 3 + 14 / 60 + 51 / 3600),
        ((-1995, 9, 24), "annular", 10 + 31 / 60 + 54 / 3600),
    )

    def test_known_eclipses(self):
        for date, name, hour in self.ECLIPSES:
            with self.subTest(date=date):
                found = find_eclipse(julian(*date) + timedelta(days=-4))
                self.assertEqual((found["body"], found["type"]), ("Sun", name))
                greatest = Moment.parse(found["greatest_utc"])
                found_at = float(terrestrial(greatest.julian_day))
                expected = julian_day(*date, hour, JULIAN)
                # The Moon of DE441 is minutes of time away from that of the catalogue four thousand years ago.
                self.assertAlmostEqual(found_at, expected, delta=(3.5 if date[0] > -1000 else 6) / 1440)
                self.assertEqual(get_cosmogram_snapshot(greatest, 33, 44)["eclipse"]["now"], name)

    def test_whole_range_can_be_calculated(self):
        # Every joint between two data files, and the last days in any time zone.
        for year in (-4000, -3999, -3600, -3001, -3000, -2400, -1800, -1200, -600, -1, 0, 1):
            for month in (1, 12):
                with self.subTest(year=year, month=month):
                    moment = julian(year, month, 31)
                    chart = get_cosmogram_snapshot(moment, 54.35, 18.65)
                    self.assertEqual(len(chart["planets"]), 12)
                    self.assertEqual(Moment.parse(chart["timestamp_utc"]), moment)

    def test_planets_can_be_pulled_across_the_years_bc_and_ad(self):
        start = julian(-1, 6, 1)
        self.assertAlmostEqual((moment_when_moved(start, "Sun", 1080) - start).days, 1095, delta=2)
        with self.assertRaisesRegex(ValueError, "4000 BC"):
            moment_when_moved(julian(-3999, 3, 1), "Sun", -90)

    def test_ancient_charts_leave_modern_ones_as_they_are(self):
        modern = datetime(1990, 5, 1, 10, tzinfo=timezone.utc)
        before = get_cosmogram_snapshot(modern, 54.35, 18.65)
        get_cosmogram_snapshot(julian(-3500, 1, 1), 54.35, 18.65)
        self.assertEqual(get_cosmogram_snapshot(modern, 54.35, 18.65), before)


JPL_APOGEES = (
    (2415020.5, 136.759), (2451545.0, 252.994), (2461000.5, 239.143), (2461010.5, 253.009), (2461018.5, 234.497),
)


# Apparent longitude and declination on 20 May 1990 at 12:30 UTC, from JPL Horizons.
JPL_1990 = {
    "Sun": (59.23308, 19.98866), "Moon": (3.54891, 5.13162), "Mercury": (38.36698, 11.1923), "Venus": (18.56479, 5.49379),
    "Mars": (352.05731, -4.78724), "Jupiter": (100.50682, 23.17542), "Saturn": (295.14465, -20.96106), "Uranus": (279.05219, -23.44885),
    "Neptune": (284.27332, -21.80888), "Pluto": (226.02937, -1.2999),
}


class PointTests(unittest.TestCase):
    """Lilith, Selena, the Parts of Fortune and Spirit and the Vertex."""

    def points(self, moment, lat=54.35, lon=18.65, zodiac="tropical"):
        chart = get_cosmogram_snapshot(moment, lat, lon, zodiac=zodiac)
        return chart, {point["name"]: point for point in chart["points"]}

    def assertNear(self, first, second, delta):
        self.assertLessEqual(abs((first - second + 180) % 360 - 180), delta)

    def test_mean_lilith_is_opposite_the_mean_perigee(self):
        # Meeus, Astronomical Algorithms, 47.7 for the perigee. It is counted along the Moon's orbit,
        # which is up to 0.12 degrees away from the place on the ecliptic.
        for year in (1600, 1900, 2000, 2026, 2300):
            moment = datetime(year, 6, 1, tzinfo=timezone.utc)
            t = (Moment.of(moment).julian_day - 2451545.0) / 36525
            perigee = 83.3532465 + 4069.0137287 * t - 0.0103200 * t**2 - t**3 / 80053
            with self.subTest(year=year):
                self.assertNear(self.points(moment)[1]["Lilith"]["longitude"], perigee + 180, 0.13)

    def test_true_lilith_agrees_with_jpl(self):
        # The apogee from the osculating elements of the Moon around the Earth in JPL Horizons at these
        # Julian days (TDB), brought to the ecliptic and equinox of date.
        for jd_tt, expected in JPL_APOGEES:
            jd = float(universal(jd_tt))
            with self.subTest(jd_tt=jd_tt):
                found = self.points(Moment.nearest_minute(jd))[1]["TrueLilith"]["longitude"]
                self.assertNear(found, expected, 0.1)

    def test_selena_goes_round_in_seven_years(self):
        start = datetime(2000, 1, 1, 12, tzinfo=timezone.utc)
        first = self.points(start)[1]["Selena"]["longitude"]
        self.assertNear(first, 242.22, 0.01)
        self.assertNear(self.points(start + timedelta(days=2556.4))[1]["Selena"]["longitude"], first, 0.1)

    def test_part_of_fortune_changes_sides_at_sunrise(self):
        for hour, by_day in ((11, True), (23, False)):
            chart, points = self.points(datetime(2024, 3, 20, hour, tzinfo=timezone.utc))
            sun, moon = (body["longitude"] for body in chart["planets"][:2])
            asc = chart["angles"]["asc"]
            ahead = moon - sun if by_day else sun - moon
            with self.subTest(by_day=by_day):
                self.assertIs(points["Fortune"]["by_day"], by_day)
                self.assertNear(points["Fortune"]["longitude"], asc + ahead, 1e-5)
                self.assertNear(points["Spirit"]["longitude"], asc - ahead, 1e-5)
        # By day the Sun is in the upper half of the chart, on every hour and at both ends of the world.
        for lat in (54.35, 0.0, -40.0):
            for hour in range(24):
                chart, points = self.points(datetime(2024, 6, 3, hour, 7, tzinfo=timezone.utc), lat=lat)
                above = (chart["planets"][0]["longitude"] - chart["angles"]["asc"]) % 360 > 180
                self.assertIs(points["Fortune"]["by_day"], above)

    def test_vertex_stands_due_west(self):
        for lat in (54.35, 30.0, -40.0):
            moment = datetime(2024, 3, 20, 11, tzinfo=timezone.utc)
            vertex = self.points(moment, lat=lat)[1]["Vertex"]["longitude"]
            jd = Moment.of(moment).julian_day
            jd_tt = float(terrestrial(jd))
            right_ascension, declination, _ = angles(turn(to_equator(jd_tt) @ to_ecliptic(jd_tt).T, direction(vertex, 0.0)))
            azimuth = horizontal(float(right_ascension), float(declination), lat, float(sidereal_angle(jd, nutation(jd_tt))) + 18.65)[0]
            self.assertAlmostEqual(azimuth, 90.0, delta=0.01)  # counted from the south to the west

    def test_same_points_in_both_zodiacs_and_all_years(self):
        for moment in (julian(-4000, 1, 31), julian(-1000, 7, 1), datetime(1990, 5, 1, tzinfo=timezone.utc), datetime(2999, 1, 1, tzinfo=timezone.utc)):
            for lat in (54.35, 0.0, 65.0, -90.0):
                args = dict(observer_lat=lat, observer_lon=18.65, house_system="W")
                charts = [get_cosmogram_snapshot(moment, zodiac=zodiac, **args) for zodiac in ("tropical", "sidereal")]
                shift = charts[0]["planets"][0]["longitude"] - charts[1]["planets"][0]["longitude"]
                for first, second in zip(charts[0]["points"], charts[1]["points"]):
                    with self.subTest(moment=moment, lat=lat, name=first["name"]):
                        self.assertNear(first["longitude"] - second["longitude"], shift, 1e-3)


class MomentTests(unittest.TestCase):
    def test_text_goes_there_and_back(self):
        for text in ("-003999-02-28T12:30:00+00:00", "0000-02-29T00:00:00+00:00", "0001-01-01T00:00:00+00:00", "2026-12-26T11:15:00+00:00"):
            self.assertEqual(Moment.parse(text).isoformat(), text)
        self.assertEqual(Moment.parse("0001-01-01T00:30:00+01:24").isoformat(), "0000-12-31T23:06:00+00:00")

    def test_rejects_other_text(self):
        for text in ("", "soon", "-009000-01-01T00:00:00+00:00", "2025-02-29T00:00:00+00:00", "2025-02-28T00:00:00"):
            with self.subTest(text=text), self.assertRaises(ValueError):
                Moment.parse(text)

    def test_local_time_before_year_one_keeps_its_day(self):
        self.assertEqual(parse_local("-003999-02-28T12:30"), datetime(401, 2, 28, 12, 30))
        self.assertEqual(parse_local("0000-02-29T12:30"), datetime(400, 2, 29, 12, 30))
        self.assertEqual(parse_local("1990-05-20T14:30"), datetime(1990, 5, 20, 14, 30))


class EclipseTests(unittest.TestCase):
    # Greatest eclipse in UT, from NASA's eclipse catalogues.
    KNOWN = (
        ("Moon", "total", datetime(2026, 3, 3, 11, 34)),
        ("Moon", "partial", datetime(2026, 8, 28, 4, 13)),
        ("Moon", "penumbral", datetime(2027, 2, 20, 23, 13)),
        ("Sun", "total", datetime(2026, 8, 12, 17, 46)),
        ("Sun", "annular", datetime(2026, 2, 17, 12, 12)),
        ("Sun", "partial", datetime(2025, 9, 21, 19, 42)),
        ("Sun", "hybrid", datetime(2023, 4, 20, 4, 17)),
    )

    @staticmethod
    def at(moment):
        return get_cosmogram_snapshot(moment.replace(tzinfo=timezone.utc), 54.35, 18.65)["eclipse"]

    def test_known_eclipses_are_shown_and_found_both_ways(self):
        for body, name, greatest in self.KNOWN:
            with self.subTest(body=body, name=name):
                shown = self.at(greatest)
                self.assertEqual((shown["body"], shown["type"]), (body, name))
                self.assertEqual(shown["now"], "total" if name == "hybrid" else name)
                known = greatest.replace(tzinfo=timezone.utc)
                self.assertLess(abs(datetime.fromisoformat(shown["greatest_utc"]) - known), timedelta(minutes=2))
                for days, backwards in ((-5, False), (5, True)):
                    found = find_eclipse(known + timedelta(days=days), backwards)
                    self.assertEqual((found["body"], found["type"]), (body, name))
                    self.assertLess(abs(datetime.fromisoformat(found["greatest_utc"]) - known), timedelta(minutes=2))

    def test_no_eclipse_at_an_ordinary_full_or_new_moon(self):
        for moment in (datetime(2026, 5, 1, 17, 23), datetime(2026, 5, 16, 20, 1), datetime(2026, 5, 9, 12)):
            self.assertIsNone(self.at(moment))

    def test_lunar_eclipse_goes_through_its_stages(self):
        # 3 March 2026: penumbra from 8:44, umbra from 9:50, total 11:04 to 12:03, umbra to 13:17, penumbra to 14:23.
        day = datetime(2026, 3, 3)
        stages = [self.at(day + timedelta(hours=h, minutes=m)) for h, m in
                  ((8, 35), (9, 0), (10, 30), (11, 30), (12, 30), (14, 0), (14, 35))]
        self.assertEqual([stage and stage["now"] for stage in stages],
                         [None, "penumbral", "partial", "total", "partial", "penumbral", None])
        self.assertLess(stages[2]["cover"]["x"], 0)  # the eastern edge, on the left, darkens first
        self.assertGreater(stages[4]["cover"]["x"], 0)
        for stage in stages[2:5]:
            self.assertAlmostEqual(stage["cover"]["radius"], 2.65, delta=0.15)

    def test_solar_eclipse_begins_in_the_west(self):
        before, after = (self.at(datetime(2026, 8, 12, *time))["cover"] for time in ((16, 10), (19, 25)))
        self.assertGreater(before["x"], 0)
        self.assertLess(after["x"], 0)

    def test_search_goes_on_from_the_eclipse_found(self):
        moment, times = datetime(2026, 1, 1, tzinfo=timezone.utc), []
        for _ in range(5):
            moment = datetime.fromisoformat(find_eclipse(moment)["greatest_utc"])
            times.append(moment)
        self.assertEqual([(t.month, t.day) for t in times], [(2, 17), (3, 3), (8, 12), (8, 28), (2, 6)])
        for expected in reversed(times[:-1]):
            moment = datetime.fromisoformat(find_eclipse(moment, backwards=True)["greatest_utc"])
            self.assertEqual(moment, expected)

    def test_eclipses_of_a_year(self):
        def of_year(year):
            return [(e["body"], e["type"], e["greatest_utc"][5:10]) for e in list_eclipses(
                datetime(year, 1, 1, tzinfo=timezone.utc), datetime(year + 1, 1, 1, tzinfo=timezone.utc))]
        # From NASA's catalogues; 1982 had seven, the most there can be.
        self.assertEqual(of_year(2026), [
            ("Sun", "annular", "02-17"), ("Moon", "total", "03-03"), ("Sun", "total", "08-12"), ("Moon", "partial", "08-28"),
        ])
        self.assertEqual(of_year(1982), [
            ("Moon", "total", "01-09"), ("Sun", "partial", "01-25"), ("Sun", "partial", "06-21"), ("Moon", "total", "07-06"),
            ("Sun", "partial", "07-20"), ("Sun", "partial", "12-15"), ("Moon", "total", "12-30"),
        ])

    def test_list_agrees_with_the_search_one_by_one(self):
        for year in (-3998, -430, 1, 1999):
            start, end = julian(year, 1, 1), julian(year + 1, 1, 1)
            found, moment = [], start
            while True:
                eclipse = find_eclipse(moment)
                moment = Moment.parse(eclipse["greatest_utc"])
                if moment >= end:
                    break
                found.append(eclipse)
            self.assertGreaterEqual(len(found), 4)
            self.assertEqual(list_eclipses(start, end), found)

    def test_list_of_an_eclipse_at_the_very_start_and_end(self):
        first, second = (Moment.of(datetime(*time, tzinfo=timezone.utc)) for time in ((2026, 2, 17, 12, 12), (2026, 3, 3, 11, 34)))
        self.assertEqual([e["body"] for e in list_eclipses(first, second)], ["Sun"])

    def test_sun_and_moon_during_an_eclipse(self):
        for body, name, greatest in self.KNOWN:
            with self.subTest(body=body, name=name):
                known = greatest.replace(tzinfo=timezone.utc)
                found = eclipse_on_earth(known)
                self.assertEqual((found["body"], found["type"]), (body, name))
                start, end = (datetime.fromisoformat(found[key]) for key in ("start_utc", "end_utc"))
                self.assertLess(abs(start + (end - start) * found["greatest_at"] - known), timedelta(minutes=2))
                turned = found["steps"][-1]["sidereal"] - found["steps"][0]["sidereal"]
                self.assertAlmostEqual(turned, (end - start) / timedelta(days=1) * 360.98565, places=2)
                self.assertAlmostEqual(math.hypot(*found["steps"][0]["sun"]) / EARTH_RADII_PER_AU, 1.0, delta=0.02)

    def test_shadow_axis_in_august_2026_crosses_the_earth_by_iceland(self):
        # NASA: greatest eclipse at 65.2 N, 25.2 W.
        found = eclipse_on_earth(datetime(2026, 8, 12, 17, 46, tzinfo=timezone.utc))
        step = found["steps"][round(found["greatest_at"] * (len(found["steps"]) - 1))]
        sun, moon = step["sun"], step["moon"]
        axis = [m - s for m, s in zip(moon, sun)]
        length = math.hypot(*axis)
        axis = [value / length for value in axis]
        middle = -sum(m * a for m, a in zip(moon, axis))
        passing = [m + a * middle for m, a in zip(moon, axis)]
        depth = math.sqrt(1 - sum(value * value for value in passing))
        x, y, z = (p - a * depth for p, a in zip(passing, axis))
        self.assertAlmostEqual(math.degrees(math.asin(z)), 65.2, delta=1.0)
        self.assertAlmostEqual((math.degrees(math.atan2(y, x)) - step["sidereal"] + 180) % 360 - 180, -25.2, delta=2.0)

    def test_no_map_without_an_eclipse(self):
        with self.assertRaises(ValueError):
            eclipse_on_earth(datetime(2026, 5, 16, 20, 1, tzinfo=timezone.utc))

    def test_list_stays_within_the_calendar_and_a_year(self):
        self.assertTrue(list_eclipses(julian(-3999, 1, 1), julian(-3998, 1, 1)))
        self.assertTrue(list_eclipses(datetime(2999, 1, 1, tzinfo=timezone.utc), datetime(2999, 12, 31, tzinfo=timezone.utc)))
        with self.assertRaises(ValueError):
            list_eclipses(datetime(2000, 1, 1, tzinfo=timezone.utc), datetime(2002, 1, 1, tzinfo=timezone.utc))

    def test_search_stays_within_the_calendar(self):
        with self.assertRaises(ValueError):
            find_eclipse(datetime(2999, 12, 28, tzinfo=timezone.utc))
        with self.assertRaises(ValueError):
            find_eclipse(julian(-3999, 1, 4), backwards=True)


class SeasonTests(unittest.TestCase):
    # In UT, from the tables of the US Naval Observatory.
    KNOWN = (
        ("March equinox", datetime(2026, 3, 20, 14, 46)),
        ("June solstice", datetime(2026, 6, 21, 8, 24)),
        ("September equinox", datetime(2026, 9, 23, 0, 5)),
        ("December solstice", datetime(2026, 12, 21, 20, 50)),
    )

    def test_known_ones_are_found_both_ways(self):
        for name, exact in self.KNOWN:
            exact = exact.replace(tzinfo=timezone.utc)
            for days, backwards in ((-80, False), (-1, False), (1, True), (80, True)):
                with self.subTest(name=name, days=days):
                    found = find_season(exact + timedelta(days=days), backwards)
                    self.assertEqual(found["name"], name)
                    self.assertLess(abs(datetime.fromisoformat(found["exact_utc"]) - exact), timedelta(minutes=2))

    def test_search_goes_on_from_the_one_found(self):
        start = moment = datetime.fromisoformat(find_season(datetime(2026, 1, 1, tzinfo=timezone.utc))["exact_utc"])
        for _ in range(8):
            moment = datetime.fromisoformat(find_season(moment)["exact_utc"])
        self.assertEqual((moment.year, moment.month), (2028, 3))
        for _ in range(8):
            moment = datetime.fromisoformat(find_season(moment, backwards=True)["exact_utc"])
        self.assertEqual(moment, start)

    def test_sun_stands_on_its_point_in_both_zodiacs(self):
        for zodiac in ("sidereal", "tropical"):
            for name, exact in self.KNOWN:
                with self.subTest(zodiac=zodiac, name=name):
                    chart = get_cosmogram_snapshot(exact.replace(tzinfo=timezone.utc), 54.35, 18.65, zodiac=zodiac)
                    point = next(p for p in chart["season_points"] if p["name"] == name)
                    away = (chart["planets"][0]["longitude"] - point["longitude"] + 180) % 360 - 180
                    self.assertLess(abs(away), 0.002)

    def test_points_give_the_nearest_time(self):
        for moment in (datetime(2026, 12, 26), datetime(2027, 1, 20), datetime(1500, 7, 1), datetime(2900, 10, 5)):
            moment = moment.replace(tzinfo=timezone.utc)
            for point in get_cosmogram_snapshot(moment, 0, 0)["season_points"]:
                away = datetime.fromisoformat(point["exact_utc"]) - moment
                self.assertLess(abs(away), timedelta(days=187))

    def test_edges_of_the_calendar(self):
        with self.assertRaises(ValueError):
            find_season(julian(-3999, 1, 4), backwards=True)
        with self.assertRaises(ValueError):
            find_season(datetime(2999, 12, 28, tzinfo=timezone.utc))


class StarTests(unittest.TestCase):
    MOMENT = datetime(2026, 12, 25, 16, 8, tzinfo=timezone.utc)

    def test_every_star_is_found_in_the_catalogue(self):
        stars = get_cosmogram_snapshot(self.MOMENT, 54.35, 18.65)["stars"]
        self.assertEqual([star["name"] for star in stars], [*COSMOGRAM_STARS, *MORE_STARS])

    def test_the_page_knows_the_same_stars_to_choose(self):
        facts = (Path(__file__).parents[1] / "frontend/src/data/facts.js").read_text(encoding="utf-8")
        table = facts.split("const MORE_STAR_FACTS = {")[1].split("\n}\n")[0]
        self.assertEqual(re.findall(r"^    '?([\w ]+?)'?: {", table, re.MULTILINE), list(MORE_STARS))

    def test_same_result_in_a_worker_thread(self):
        # Swiss Ephemeris keeps its settings per thread, and the server uses worker threads.
        with ThreadPoolExecutor(1) as pool:
            result = pool.submit(get_cosmogram_snapshot, self.MOMENT, 54.35, 18.65).result()
        self.assertEqual(result, get_cosmogram_snapshot(self.MOMENT, 54.35, 18.65))

    def test_known_tropical_positions_at_j2000(self):
        moment = datetime(2000, 1, 1, 12, tzinfo=timezone.utc)
        stars = {s["name"]: s for s in get_cosmogram_snapshot(moment, 54.35, 18.65, zodiac="tropical")["stars"]}
        for name, longitude, latitude in (
            ("Regulus", 149.83, 0.46), ("Spica", 203.84, -2.05), ("Aldebaran", 69.79, -5.47), ("Sirius", 104.08, -39.6),
            ("Beehive", 127.32, 1.22), ("Pleiades", 59.99, 4.05), ("Sargas", 265.6, -19.65),
            ("Sadalmelik", 333.35, 10.66), ("Asellus Australis", 128.72, 0.08),
        ):
            self.assertAlmostEqual(stars[name]["longitude"], longitude, delta=0.02)
            self.assertAlmostEqual(stars[name]["latitude"], latitude, delta=0.02)

    def test_zodiac_does_not_change_star_conjunctions(self):
        found = [
            {(c["star"], c["body"]): c["orb"] for c in
             get_cosmogram_snapshot(self.MOMENT, 54.35, 18.65, zodiac=zodiac)["star_conjunctions"]}
            for zodiac in ("sidereal", "tropical")
        ]
        self.assertIn(("Procyon", "Moon"), found[0])
        self.assertEqual(found[0].keys(), found[1].keys())
        for pair, orb in found[0].items():
            self.assertAlmostEqual(orb, found[1][pair], delta=0.001)

    def test_conjunctions_reach_two_degrees_across_aries(self):
        stars = [{"name": "Star", "longitude": 359.0}]
        planets = [{"name": "Sun", "longitude": 0.9}, {"name": "Moon", "longitude": 1.1}]
        self.assertEqual(_get_star_conjunctions(stars, planets, {"asc": 358.5}), [
            {"star": "Star", "body": "ASC", "orb": 0.5},
            {"star": "Star", "body": "Sun", "orb": 1.9},
        ])


class MajorAspectTests(unittest.TestCase):
    def test_detects_conjunction_with_orb(self):
        planets = [
            {"name": "Sun", "longitude": 10.0},
            {"name": "Moon", "longitude": 13.5},
        ]
        aspects = _get_major_aspects(planets)
        self.assertEqual(len(aspects), 1)
        self.assertEqual(aspects[0]["type"], "conjunction")
        self.assertAlmostEqual(aspects[0]["orb"], 3.5)

    def test_detects_major_aspects_and_respects_orbs(self):
        planets = [
            {"name": "Sun", "longitude": 0.0},
            {"name": "Moon", "longitude": 120.0},
            {"name": "Mars", "longitude": 61.0},
            {"name": "Saturn", "longitude": 94.0},
            {"name": "Jupiter", "longitude": 181.0},
            {"name": "Venus", "longitude": 35.0},
        ]
        aspects = _get_major_aspects(planets)
        found = {(item["planet1"], item["planet2"], item["type"]) for item in aspects}
        self.assertIn(("Sun", "Moon", "trine"), found)
        self.assertIn(("Sun", "Mars", "sextile"), found)
        self.assertIn(("Sun", "Saturn", "square"), found)
        self.assertIn(("Sun", "Jupiter", "opposition"), found)
        self.assertNotIn(("Sun", "Venus", "sextile"), found)

    def test_conjunction_starts_at_ten_degrees(self):
        def kinds(separation):
            return [a["type"] for a in _get_major_aspects([
                {"name": "Sun", "longitude": 355.0},
                {"name": "Moon", "longitude": (355.0 + separation) % 360},
            ])]
        self.assertEqual(kinds(9.9), ["conjunction"])
        self.assertEqual(kinds(10.1), [])
        self.assertEqual(kinds(188.1), [])

    def test_returns_stable_sorted_results(self):
        planets = [
            {"name": "Sun", "longitude": 0.0},
            {"name": "Moon", "longitude": 2.0},
            {"name": "Mars", "longitude": 118.0},
        ]
        aspects = _get_major_aspects(planets)
        self.assertEqual(
            aspects,
            sorted(aspects, key=lambda item: (item["orb"], item["planet1"], item["planet2"])),
        )


class MinorAspectTests(unittest.TestCase):
    def kinds(self, separation):
        return [a["type"] for a in _get_minor_aspects([
            {"name": "Sun", "longitude": 350.0},
            {"name": "Moon", "longitude": (350.0 + separation) % 360},
        ])]

    def test_detects_each_minor_aspect_within_two_degrees(self):
        for name, angle in (
            ("semisextile", 30), ("semisquare", 45), ("quintile", 72),
            ("sesquiquadrate", 135), ("biquintile", 144), ("quincunx", 150),
        ):
            with self.subTest(aspect=name):
                self.assertEqual(self.kinds(angle), [name])
                self.assertEqual(self.kinds(angle + 1.9), [name])
                self.assertEqual(self.kinds(360 - angle), [name])
                self.assertEqual(self.kinds(angle + 2.1), [])

    def test_major_aspects_are_not_minor(self):
        for angle in (0, 60, 90, 120, 180):
            self.assertEqual(self.kinds(angle), [])


class DeclinationAspectTests(unittest.TestCase):
    MOMENT = datetime(1990, 5, 20, 12, 30, tzinfo=timezone.utc)

    def kinds(self, one, other):
        return [(a["type"], a["orb"]) for a in _get_declination_aspects([
            {"name": "Sun", "declination": one}, {"name": "Moon", "declination": other},
        ])]

    def test_side_of_the_equator_tells_the_two_apart(self):
        self.assertEqual(self.kinds(20.0, 20.9), [("parallel", 0.9)])
        self.assertEqual(self.kinds(-20.0, -19.5), [("parallel", 0.5)])
        self.assertEqual(self.kinds(20.0, -20.9), [("contraparallel", 0.9)])
        self.assertEqual(self.kinds(20.0, 21.1), [])
        self.assertEqual(self.kinds(-20.0, 21.1), [])

    def test_near_the_equator_there_is_only_one_of_them(self):
        self.assertEqual(self.kinds(0.3, -0.2), [("contraparallel", 0.1)])
        self.assertEqual(self.kinds(0.3, 0.2), [("parallel", 0.1)])

    def test_declinations_agree_with_jpl(self):
        for zodiac in ("sidereal", "tropical"):
            for body in get_cosmogram_snapshot(self.MOMENT, 54.35, 18.65, zodiac=zodiac)["planets"]:
                if body["name"] in JPL_1990:
                    with self.subTest(body=body["name"], zodiac=zodiac):
                        self.assertAlmostEqual(body["declination"], JPL_1990[body["name"]][1], delta=0.00005)

    def test_south_node_mirrors_the_north_node_and_has_no_parallels(self):
        chart = get_cosmogram_snapshot(self.MOMENT, 54.35, 18.65)
        bodies = {body["name"]: body for body in chart["planets"]}
        self.assertEqual(bodies["SNode"]["declination"], -bodies["NNode"]["declination"])
        self.assertTrue(chart["declination_aspects"])
        self.assertNotIn("SNode", {name for a in chart["declination_aspects"] for name in (a["planet1"], a["planet2"])})


class PointConjunctionTests(unittest.TestCase):
    ANGLES = {"asc": 100.0, "dsc": 280.0, "mc": 355.0, "ic": 175.0}

    def test_finds_conjunctions_with_angles_and_south_node(self):
        planets = [
            {"name": "Sun", "longitude": 171.0},
            {"name": "Moon", "longitude": 4.0},
            {"name": "Mars", "longitude": 269.9},
            {"name": "Jupiter", "longitude": 52.0},
            {"name": "NNode", "longitude": 225.0},
            {"name": "SNode", "longitude": 45.0},
        ]
        found = {(a["planet1"], a["planet2"], a["orb"]) for a in _get_point_conjunctions(planets, self.ANGLES)}
        self.assertEqual(found, {("Sun", "IC", 4.0), ("Moon", "MC", 9.0), ("Jupiter", "SNode", 7.0)})

    def test_nodes_are_not_paired_with_each_other(self):
        planets = [{"name": "NNode", "longitude": 281.0}, {"name": "SNode", "longitude": 101.0}]
        found = {(a["planet1"], a["planet2"]) for a in _get_point_conjunctions(planets, self.ANGLES)}
        self.assertEqual(found, {("NNode", "DSC"), ("SNode", "ASC")})


class HouseAssignmentTests(unittest.TestCase):
    CUSPS = [(350 + index * 30) % 360 for index in range(12)]

    def test_assigns_longitudes_across_zero_degrees(self):
        self.assertEqual(_house_number(355, self.CUSPS), 1)
        self.assertEqual(_house_number(5, self.CUSPS), 1)
        self.assertEqual(_house_number(349.999, self.CUSPS), 12)

    def test_exact_cusp_belongs_to_house_that_starts_there(self):
        self.assertEqual(_house_number(350, self.CUSPS), 1)
        self.assertEqual(_house_number(20, self.CUSPS), 2)
        self.assertEqual(_house_number(320, self.CUSPS), 12)

    def test_sub_microdegree_position_before_cusp_stays_in_previous_house(self):
        cusp = self.CUSPS[3]
        longitude = cusp - 0.0000001
        self.assertEqual(round(longitude, 6), round(cusp, 6))
        self.assertEqual(_house_number(longitude, self.CUSPS), 3)

    def test_rejects_invalid_cusp_order(self):
        invalid = list(self.CUSPS)
        invalid[4], invalid[5] = invalid[5], invalid[4]
        with self.assertRaisesRegex(ValueError, "cyclic zodiac order"):
            _house_number(42, invalid)

    def test_requires_twelve_cusps(self):
        with self.assertRaisesRegex(ValueError, "12 house cusps"):
            _house_number(10, self.CUSPS[:-1])


class CosmogramSnapshotTests(unittest.TestCase):
    UTC_TIME = datetime(1990, 5, 20, 12, 30, tzinfo=timezone.utc)

    def test_equivalent_timezone_offsets_produce_same_instant(self):
        utc_result = get_cosmogram_snapshot(
            self.UTC_TIME, observer_lat=54.35, observer_lon=18.65
        )
        local_result = get_cosmogram_snapshot(
            self.UTC_TIME.astimezone(timezone(timedelta(hours=2))),
            observer_lat=54.35,
            observer_lon=18.65,
        )
        self.assertEqual(utc_result["timestamp_utc"], local_result["timestamp_utc"])
        self.assertEqual(utc_result["planets"], local_result["planets"])
        self.assertEqual(utc_result["angles"], local_result["angles"])

    def test_returns_twelve_houses_and_four_angles(self):
        result = get_cosmogram_snapshot(
            self.UTC_TIME, observer_lat=54.35, observer_lon=18.65
        )
        self.assertEqual(len(result["houses"]), 12)
        self.assertTrue(all(1 <= body["house"] <= 12 for body in result["planets"]))
        self.assertEqual(
            set(result["angles"]),
            {"asc", "dsc", "mc", "ic"},
        )
        self.assertEqual(result["meta"]["zodiac"], "sidereal")
        self.assertEqual(result["meta"]["ayanamsha"], "fagan_bradley")

    def test_all_exposed_house_systems_are_supported_at_mid_latitudes(self):
        for code in ("P", "W", "A", "K", "R", "C"):
            with self.subTest(house_system=code):
                result = get_cosmogram_snapshot(
                    self.UTC_TIME,
                    observer_lat=54.35,
                    observer_lon=18.65,
                    house_system=code,
                )
                self.assertEqual(len(result["houses"]), 12)
                self.assertEqual(result["meta"]["house_system"], code)

    def test_rejects_naive_datetime(self):
        with self.assertRaisesRegex(ValueError, "timezone"):
            get_cosmogram_snapshot(
                datetime(1990, 5, 20, 12, 30),
                observer_lat=54.35,
                observer_lon=18.65,
            )

    def test_rejects_invalid_coordinates(self):
        with self.assertRaisesRegex(ValueError, "Latitude/longitude"):
            get_cosmogram_snapshot(
                self.UTC_TIME, observer_lat=91, observer_lon=18.65
            )

    def test_rejects_non_finite_coordinates(self):
        for latitude, longitude in (
            (float("nan"), 18.65),
            (54.35, float("inf")),
        ):
            with self.subTest(latitude=latitude, longitude=longitude):
                with self.assertRaisesRegex(ValueError, "Latitude/longitude"):
                    get_cosmogram_snapshot(
                        self.UTC_TIME,
                        observer_lat=latitude,
                        observer_lon=longitude,
                    )

    def test_rejects_non_ascii_house_system_code(self):
        with self.assertRaisesRegex(ValueError, "Unsupported house system"):
            get_cosmogram_snapshot(
                self.UTC_TIME,
                observer_lat=54.35,
                observer_lon=18.65,
                house_system="Ж",
            )

    def test_rejects_unsupported_house_system_code(self):
        with self.assertRaisesRegex(ValueError, "Unsupported house system"):
            get_cosmogram_snapshot(
                self.UTC_TIME,
                observer_lat=54.35,
                observer_lon=18.65,
                house_system="X",
            )


class TropicalZodiacTests(unittest.TestCase):
    MOMENT = datetime(1990, 5, 20, 12, 30, tzinfo=timezone.utc)

    def snapshot(self, **options):
        return get_cosmogram_snapshot(self.MOMENT, observer_lat=54.35, observer_lon=18.65, **options)

    def test_tropical_positions_agree_with_jpl(self):
        result = self.snapshot(zodiac="tropical")
        bodies = {body["name"]: body for body in result["planets"]}
        for name, (longitude, _) in JPL_1990.items():
            with self.subTest(body=name):
                self.assertAlmostEqual(bodies[name]["longitude"], longitude, delta=0.00005)
        # From Swiss Ephemeris 2.10, which the site used before.
        self.assertAlmostEqual(result["angles"]["asc"], 175.9619, delta=0.0002)
        self.assertAlmostEqual(result["angles"]["mc"], 84.5425, delta=0.0002)
        self.assertEqual(bodies["Sun"]["zodiac_sign"], "Taurus")
        self.assertEqual(result["meta"]["zodiac"], "tropical")
        self.assertIsNone(result["meta"]["ayanamsha"])

    def test_zodiac_does_not_change_houses_or_aspects(self):
        sidereal, tropical = self.snapshot(), self.snapshot(zodiac="tropical")
        self.assertEqual([body["house"] for body in sidereal["planets"]], [body["house"] for body in tropical["planets"]])
        kinds = [{(a["planet1"], a["planet2"], a["type"]) for a in chart["aspects"]} for chart in (sidereal, tropical)]
        self.assertEqual(kinds[0], kinds[1])

    def test_whole_sign_houses_start_at_tropical_signs(self):
        result = self.snapshot(zodiac="tropical", house_system="W")
        for house in result["houses"]:
            self.assertAlmostEqual(house["cusp"] % 30, 0, places=5)

    def test_rejects_unknown_zodiac(self):
        with self.assertRaisesRegex(ValueError, "Unsupported zodiac"):
            self.snapshot(zodiac="draconic")


class MovedBodyTests(unittest.TestCase):
    MOMENT = datetime(2026, 12, 26, 9, 46, tzinfo=timezone.utc)

    def body(self, moment, name, zodiac="sidereal"):
        chart = get_cosmogram_snapshot(moment, observer_lat=54.35, observer_lon=18.65, zodiac=zodiac)
        return next(p for p in chart["planets"] if p["name"] == name)

    def moved(self, moment, name, later, zodiac="sidereal"):
        difference = self.body(later, name, zodiac)["longitude"] - self.body(moment, name, zodiac)["longitude"]
        return (difference + 180) % 360 - 180

    def test_every_body_comes_to_the_asked_place(self):
        for zodiac in ("sidereal", "tropical"):
            for name in [*BODY_MOTION, "SNode"]:
                for turn in (-400, -170, -33, -2.5, 0, 0.4, 12, 95, 365):
                    with self.subTest(body=name, turn=turn, zodiac=zodiac):
                        later = moment_when_moved(self.MOMENT, name, turn, zodiac=zodiac)
                        error = (self.moved(self.MOMENT, name, later, zodiac) - turn + 180) % 360 - 180
                        self.assertAlmostEqual(error, 0, delta=0.01)

    def test_whole_turns_take_as_long_as_they_should(self):
        for name, turn, days in (("Moon", 360, 27.3), ("Moon", -720, -54.6), ("Sun", 360, 365.3), ("Saturn", 360, 10759), ("NNode", 360, -6798)):
            with self.subTest(body=name, turn=turn):
                passed = (moment_when_moved(self.MOMENT, name, turn) - Moment.of(self.MOMENT)).total_seconds() / 86400
                self.assertAlmostEqual(passed / days, 1, delta=0.04)

    def test_retrograde_planet_follows_its_path_and_then_leaves_it(self):
        # Mercury was retrograde from 15 March to 7 April 2025.
        start = datetime(2025, 3, 25, tzinfo=timezone.utc)
        self.assertTrue(self.body(start, "Mercury")["retrograde"])
        on_path = moment_when_moved(start, "Mercury", -2)
        end = Moment.of(datetime(2025, 4, 7, tzinfo=timezone.utc))
        self.assertTrue(Moment.of(start) < on_path < end)
        self.assertLess(moment_when_moved(start, "Mercury", -30), Moment.of(start))
        self.assertGreater(moment_when_moved(start, "Mercury", 30), end)

    def test_time_never_turns_back_while_a_direct_planet_is_pulled_forward(self):
        start = datetime(2025, 2, 25, tzinfo=timezone.utc)
        moments = [moment_when_moved(start, "Mercury", turn / 2) for turn in range(0, 120)]
        self.assertEqual(moments, sorted(moments))

    def test_kept_horizon(self):
        for name in ("Sun", "Mercury", "Saturn"):
            with self.subTest(body=name):
                later = moment_when_moved(self.MOMENT, name, 40, keep_horizon=True)
                angles = [get_cosmogram_snapshot(m, 54.35, 18.65, zodiac="tropical")["angles"]["asc"] for m in (self.MOMENT, later)]
                self.assertAlmostEqual((angles[1] - angles[0] + 180) % 360 - 180, 0, delta=0.7)
                self.assertAlmostEqual(self.moved(self.MOMENT, name, later), 40, delta=1.2)

    def test_stays_within_the_calendar(self):
        with self.assertRaisesRegex(ValueError, "calendar"):
            moment_when_moved(datetime(2990, 1, 1, tzinfo=timezone.utc), "Saturn", 300)

    def test_rejects_unknown_body(self):
        with self.assertRaisesRegex(ValueError, "Unknown body"):
            moment_when_moved(self.MOMENT, "Vulcan", 3)


class PolarHouseTests(unittest.TestCase):
    def test_polar_birthplace_suggests_whole_sign(self):
        moment = datetime(1990, 5, 1, 10, tzinfo=timezone.utc)
        with self.assertRaisesRegex(ValueError, "Choose Whole Sign"):
            get_cosmogram_snapshot(moment, observer_lat=69.65, observer_lon=18.96, house_system="P")
        get_cosmogram_snapshot(moment, observer_lat=69.65, observer_lon=18.96, house_system="W")


if __name__ == "__main__":
    unittest.main()

import json
import os
import unittest

from astronomy import frames
from astronomy.times import terrestrial
from comet_engine import _mansion_edges, lunar_mansion, lunar_mansions
from mansions import DATA, mansions_at, nakshatra_starts
from moments import Moment
from sky_engine import get_cosmogram_snapshot


def chart(moment, zodiac="sidereal"):
    found = get_cosmogram_snapshot(Moment.parse(moment), 54.35, 18.65, zodiac=zodiac)
    return found, mansions_at(found["julian_day"], found["planets"], zodiac)


def difference(a, b):
    return (a - b + 180.0) % 360.0 - 180.0


class ChineseMansionsTest(unittest.TestCase):
    def test_widths_are_those_written_down_in_the_han_dynasty(self):
        edges = _mansion_edges(-65)
        for item, start, end in zip(lunar_mansions(), edges, edges[1:] + edges[:1]):
            with self.subTest(mansion=item["pinyin"]):
                self.assertAlmostEqual(((end - start) % 360.0) * 365.25 / 360.0, item["han_width"], delta=2.1)

    def test_they_go_around_the_sky_once_at_all_times(self):
        for year in range(-3999, 3000, 250):
            edges = _mansion_edges(year)
            self.assertAlmostEqual(sum((b - a) % 360 for a, b in zip(edges, edges[1:] + edges[:1])), 360.0, delta=1e-6, msg=year)

    def test_zi_lost_its_width(self):
        jd = 2451545.0
        width = {year: difference(_mansion_edges(year)[20], _mansion_edges(year)[19]) for year in (-100, 1200, 2000)}
        self.assertGreater(width[-100], 1.0)
        self.assertTrue(0 < width[1200] < 0.1)
        self.assertEqual(width[2000], 0.0)
        self.assertEqual(lunar_mansion(_mansion_edges(2000)[20] + 1.0, jd)["number"], 21)
        self.assertEqual(lunar_mansion(_mansion_edges(2000)[20] - 1.0, jd)["number"], 19)


class NakshatrasTest(unittest.TestCase):
    def test_unequal_ones_are_those_of_garga(self):
        # Ends of the nakshatras counted from Ashvini, from the table in Sewell and Dikshit, whole degrees.
        ends = [13, 20, 33, 53, 66, 73, 93, 106, 113, 126, 140, 160, 173, 186, 193, 213, 226, 233, 246, 260, 280, 293, 306, 313, 326, 346, 360]
        starts = nakshatra_starts(0.0, True)
        found = [(start - starts[0]) % 360.0 for start in starts[1:]] + [360.0]
        self.assertEqual([int(end + 1e-6) for end in found], ends)

    def test_both_begin_at_the_star_of_dhanishtha(self):
        for zodiac in ("sidereal", "tropical"):
            _, found = chart("2026-12-27T12:00:00+00:00", zodiac)
            dhanishtha = found["indian"][22]
            self.assertEqual(dhanishtha["equal"], dhanishtha["star_longitude"])
            self.assertEqual(dhanishtha["unequal"], dhanishtha["star_longitude"])

    def test_most_stars_stand_in_their_own_nakshatra(self):
        _, found = chart("2026-12-27T12:00:00+00:00")
        starts = [item["equal"] for item in found["indian"]]
        inside = [(item["star_longitude"] - start + 1e-3) % 360.0 < 360 / 27 for item, start in zip(found["indian"], starts)]
        self.assertEqual(sum(inside), 22)


class BothTest(unittest.TestCase):
    def test_zodiac_only_turns_them(self):
        first, sidereal = chart("1986-02-09T11:00:00+00:00")
        _, tropical = chart("1986-02-09T11:00:00+00:00", "tropical")
        self.assertEqual(sidereal["places"], tropical["places"])
        shift = frames.ayanamsha(terrestrial(first["julian_day"]))
        for a, b in zip(sidereal["chinese"], tropical["chinese"]):
            self.assertAlmostEqual(difference(b["longitude"], a["longitude"]), shift, delta=3e-4)

    def test_place_agrees_with_the_declination_of_the_chart(self):
        # The Sun is on the ecliptic, so it is in the mansion drawn at its longitude.
        for month in range(1, 13):
            found, mansions = chart(f"2026-{month:02}-15T12:00:00+00:00")
            sun = found["planets"][0]["longitude"]
            past = [((sun - item["longitude"]) % 360.0, -item["number"]) for item in mansions["chinese"]]
            self.assertEqual(mansions["places"]["Sun"]["number"], -min(past)[1])

    def test_whole_calendar(self):
        for moment in ("-003999-06-01T00:00:00+00:00", "0001-06-01T00:00:00+00:00", "2999-06-01T00:00:00+00:00"):
            _, found = chart(moment)
            self.assertEqual((len(found["chinese"]), len(found["indian"]), len(found["places"])), (28, 27, 12))

    def test_sources_are_given(self):
        for name in ("comets/lunar_mansions.json", "nakshatras.json"):
            with open(os.path.join(DATA, name), encoding="utf-8") as file:
                self.assertTrue(json.load(file)["sources"])

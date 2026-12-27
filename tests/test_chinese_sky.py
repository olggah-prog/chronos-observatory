import json
import math
import os
import unittest

import swisseph as swe

from chinese_sky import DAYS, chinese_sky
from comet_engine import lunar_mansions
from moments import Moment
from sky_engine import _use_ephemeris, get_cosmogram_snapshot

FIGURES = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "frontend", "src", "data", "chinese_sky.json")


def direction(ra, dec):
    ra, dec = math.radians(ra), math.radians(dec)
    return [math.cos(dec) * math.cos(ra), math.cos(dec) * math.sin(ra), math.sin(dec)]


class ChineseSkyTests(unittest.TestCase):
    def test_days_are_those_of_swiss_ephemeris(self):
        year = chinese_sky(Moment.parse("2026-01-01T00:00:00+00:00"))
        self.assertEqual({len(places) for places in year["places"].values()}, {DAYS + 1})
        _use_ephemeris()
        start = Moment.parse(year["start_utc"]).julian_day
        place = swe.calc_ut(start + 200, swe.JUPITER, swe.FLG_SWIEPH | swe.FLG_EQUATORIAL)[0]
        self.assertAlmostEqual(year["places"]["Jupiter"][200][0], place[0], places=3)
        self.assertAlmostEqual(year["places"]["Jupiter"][200][1], place[1], places=3)

    def test_ayanamsha_is_that_of_the_chart(self):
        year = chinese_sky(Moment.parse("2026-01-01T00:00:00+00:00"))
        chart = get_cosmogram_snapshot(Moment.parse("2026-07-01T00:00:00+00:00"), observer_lat=52.2, observer_lon=21.0)
        self.assertAlmostEqual(year["ayanamsha"], chart["meta"]["ayanamsha_value"], places=2)

    def test_the_first_and_last_years_of_the_calendar(self):
        for start in ("-004000-12-02T00:00:00+00:00", "2999-01-01T00:00:00+00:00"):
            with self.subTest(start=start):
                year = chinese_sky(Moment.parse(start))
                self.assertGreaterEqual(len(year["places"]["Moon"]), 365)

    def test_halley_is_there_in_837_only_while_it_is_bright(self):
        comets = {comet["id"]: comet for comet in chinese_sky(Moment.parse("0837-01-01T00:00:00+00:00"))["comets"]}
        halley = comets["1P"]
        self.assertTrue(halley["places"][0][2] and halley["places"][-1][2])
        self.assertLess(halley["first_day"], 95)  # it passed the Earth on 11 April
        self.assertGreater(halley["first_day"] + len(halley["places"]), 105)
        self.assertNotIn("1P", {comet["id"] for comet in chinese_sky(Moment.parse("2026-01-01T00:00:00+00:00"))["comets"]})

    def test_each_mansion_has_its_star_in_its_own_constellation(self):
        with open(FIGURES, encoding="utf-8") as file:
            data = json.load(file)
        main = [figure for figure in data["figures"] if figure["main"]]
        self.assertEqual([figure["area"] for figure in main], list(range(1, 29)))
        for mansion, figure in zip(lunar_mansions(), main):
            star = direction(mansion["ra_deg"], mansion["dec_deg"])
            nearest = max(sum(a * b for a, b in zip(star, direction(*data["stars"][index][:2]))) for chain in figure["lines"] for index in chain)
            with self.subTest(mansion=mansion["pinyin"]):
                self.assertLess(math.degrees(math.acos(min(1.0, nearest))), 0.1)


if __name__ == "__main__":
    unittest.main()

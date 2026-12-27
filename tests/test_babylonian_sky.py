import json
import math
import os
import unittest

import swisseph as swe

from chinese_sky import chinese_sky
from moments import Moment
from sky_engine import _use_ephemeris

FIGURES = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "frontend", "src", "data", "babylonian_sky.json")


def direction(ra, dec):
    ra, dec = math.radians(ra), math.radians(dec)
    return [math.cos(dec) * math.cos(ra), math.cos(dec) * math.sin(ra), math.sin(dec)]


class BabylonianSkyTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        with open(FIGURES, encoding="utf-8") as file:
            cls.data = json.load(file)

    def test_the_path_of_the_moon_has_the_18_names_of_the_text_in_their_order(self):
        on_path = [figure for figure in self.data["figures"] if figure.get("moon")]
        self.assertEqual([figure["moon"] for figure in on_path], list(range(1, 19)))
        self.assertEqual([figure["old"] for figure in on_path[:4]], ["Mul-mul", "Gu-an-na", "Sipa-zi-an-na", "Shu-gi"])
        self.assertEqual(on_path[-1]["old"], "Lu-hun-ga")

    def test_the_moon_comes_near_the_constellations_of_its_path(self):
        year = chinese_sky(Moment.parse("-000999-01-01T00:00:00+00:00"))
        rows, tilt = year["from_j2000"], math.radians(year["obliquity"])
        for figure in self.data["figures"]:
            if not figure.get("moon"):
                continue
            latitudes = []
            for index in {index for chain in figure["lines"] for index in chain}:
                x, y, z = (sum(a * b for a, b in zip(row, direction(*self.data["stars"][index][:2]))) for row in rows)
                latitudes.append(math.degrees(math.asin(z * math.cos(tilt) - y * math.sin(tilt))))
            with self.subTest(figure=figure["name"]):
                # The Shepherd reaches farthest away: his head is 13 degrees south of the ecliptic.
                self.assertLess(min(abs(latitude) for latitude in latitudes), 14)

    def test_all_but_three_constellations_stand_in_the_path_of_the_text_in_its_time(self):
        year = chinese_sky(Moment.parse("-000999-01-01T00:00:00+00:00"))
        border = math.degrees(math.asin(math.sin(math.radians(45)) * math.sin(math.radians(year["obliquity"]))))
        wrong = []
        for figure in self.data["figures"]:
            if "path" not in figure:
                continue
            places = [direction(*self.data["stars"][index][:2]) for index in {index for chain in figure["lines"] for index in chain}]
            middle = [sum(place[axis] for place in places) for axis in range(3)]
            z = sum(a * b for a, b in zip(year["from_j2000"][2], middle)) / math.hypot(*middle)
            declination = math.degrees(math.asin(z))
            path = "Enlil" if declination > border else "Ea" if declination < -border else "Anu"
            if path != figure["path"]:
                wrong.append(figure["name"])
        self.assertEqual(wrong, ["Rooster", "Arrow", "Bow"])

    def test_the_sidereal_zodiac_of_the_site_agrees_with_the_babylonian_one_of_huber(self):
        _use_ephemeris()
        day = swe.julday(-99, 1, 1)
        shifts = []
        for zodiac in (swe.SIDM_FAGAN_BRADLEY, swe.SIDM_BABYL_HUBER):
            swe.set_sid_mode(zodiac)
            shifts.append(swe.get_ayanamsa_ut(day))
        swe.set_sid_mode(swe.SIDM_FAGAN_BRADLEY)
        self.assertAlmostEqual(*shifts, delta=0.01)


if __name__ == "__main__":
    unittest.main()

"""Checks frontend/src/utils/poleStars.js against the calculation of the server. It needs node and the packages of the frontend, and is left out without them."""
import json
import math
import os
import shutil
import subprocess
import tempfile
import unittest

from astronomy import frames, houses, places, stars
from astronomy.seasons import sun_after
from astronomy.times import JULIAN, julian_day, sidereal_angle, terrestrial

FRONTEND = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "frontend")
ESBUILD = os.path.join(FRONTEND, "node_modules", ".bin", "esbuild")
GIZA = (31.13, 29.98)
YEARS = [-2999, -2799, -2559, -1319, -1, 139, 1000, 2000, 2900]
SCRIPT = """
import * as poles from './src/utils/poleStars'
const years = %s
console.log(JSON.stringify({
  thuban: years.map(poles.thubanDistance), sirius: years.map(poles.siriusOver), passages: poles.passages(),
  empty: poles.nearestStar(400), newYears: poles.NEW_YEARS, back: [-11999, -2799, 2000, 9000].map(year => poles.yearAt(poles.onMap(poles.poleOf(year)))),
}))
"""


def new_year(day):
    """How many days a day is after the nearest first day of the Egyptian calendar, whose years have 365 days."""
    return (day - 1448638 + 182) % 365 - 182  # 26 February 747 BC was one


@unittest.skipUnless(shutil.which("node") and os.path.exists(ESBUILD), "node or the packages of the frontend are not there")
class PoleStarTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        with tempfile.TemporaryDirectory() as folder:
            out = os.path.join(folder, "poles.mjs")
            subprocess.run([ESBUILD, "--bundle", "--format=esm", "--loader=js", "--log-level=error", f"--outfile={out}"],
                           input=SCRIPT % json.dumps(YEARS), text=True, check=True, cwd=FRONTEND)
            cls.found = json.loads(subprocess.run(["node", out], capture_output=True, text=True, check=True).stdout)

    @staticmethod
    def declination(star, year):
        return stars.equatorial((star,), julian_day(year, 1, 1, 12.0, JULIAN), apparent=False)[0][1]

    @staticmethod
    def turned(jd):
        return sidereal_angle(jd, frames.nutation(float(terrestrial(jd))))

    def test_thuban_and_sirius_stand_where_the_server_has_them(self):
        for year, distance, sirius in zip(YEARS, self.found["thuban"], self.found["sirius"]):
            self.assertAlmostEqual(distance, 90 - self.declination("Thuban", year), delta=0.02)
            self.assertAlmostEqual(sirius["height"], 90 - GIZA[1] + self.declination("Sirius", year), delta=0.04)

    def test_sirius_comes_back_when_the_sun_is_ten_degrees_below_the_horizon(self):
        for year, sirius in zip(YEARS, self.found["sirius"]):
            solstice = sun_after(90, julian_day(year, 3, 1, 0.0, JULIAN))
            ra, dec = stars.equatorial(("Sirius",), solstice)[0][:2]
            half = math.degrees(math.acos(-math.tan(math.radians(GIZA[1])) * math.tan(math.radians(dec))))
            for day in range(-30, 80):
                noon = math.floor(solstice) + day
                ahead = (ra - half - GIZA[0] - self.turned(noon)) % 360
                rises = noon + ahead / 360.98564736629
                sun = places.equatorial("Sun", rises)
                turned = self.turned(rises) + GIZA[0]
                height = houses.horizontal(sun[0], sun[1], GIZA[1], turned)[1]
                if math.sin(math.radians(turned - sun[0])) < 0 and height <= -10:
                    break
            self.assertAlmostEqual(sirius["days"], rises - solstice, delta=2.5)

    def test_the_pole_stars_come_in_their_order(self):
        stars = [(item["name"], item["year"], round(item["distance"], 1)) for item in self.found["passages"]]
        self.assertEqual([name for name, _, _ in stars], [
            "Vega", "Tau Herculis", "Edasich", "Thuban", "Kochab", "Polaris", "Errai", "Alderamin", "Deneb", "Delta Cygni", "Vega"])
        self.assertIn(("Thuban", -2799, 0.1), stars)
        self.assertIn(("Polaris", 2100, 0.5), stars)
        self.assertFalse(self.found["empty"]["isPole"])

    def test_the_calendar_begins_with_sirius_in_the_years_of_the_picture(self):
        for year in self.found["newYears"]:
            solstice = sun_after(90, julian_day(year, 3, 1, 0.0, JULIAN))
            index = YEARS.index(-2799 if year < -2000 else -1319)
            self.assertLessEqual(abs(new_year(round(solstice + self.found["sirius"][index]["days"]))), 4)

    def test_a_point_on_the_way_gives_its_year(self):
        for found, year in zip(self.found["back"], [-11999, -2799, 2000, 9000]):
            self.assertAlmostEqual(found, year, delta=100)


if __name__ == "__main__":
    unittest.main()

"""The Jyotish chart: the Lahiri zodiac, the nine grahas and the beginning of the Vimshottari periods."""
import unittest

from astronomy import frames
from jyotish import DASHA_YEARS, NAKSHATRA, YEAR, dasha_beginning, grahas_at, grahas_by_day, jyotish_chart
from moments import Moment
from sky_engine import get_cosmogram_snapshot

BIRTH = Moment.parse("1990-05-20T14:30:00+02:00")


def difference(a, b):
    return (a - b + 180.0) % 360.0 - 180.0


class JyotishTest(unittest.TestCase):
    def test_lahiri_is_the_ayanamsha_of_the_indian_calendar_reform(self):
        # 23°15'00.658" on 21 March 1956, the equinox at which the reform fixed it. The mean value is meant, so nutation is left as the margin.
        chart = jyotish_chart(Moment.parse("1956-03-21T00:00:00+00:00"), 0, 0)
        self.assertAlmostEqual(chart["ayanamsha"], 23 + 15 / 60 + 0.658 / 3600, delta=0.006)

    def test_the_chart_is_the_one_of_the_wheel_moved_by_the_difference_of_the_zodiacs(self):
        chart = jyotish_chart(BIRTH, 54.35, 18.65)
        wheel = get_cosmogram_snapshot(BIRTH, 54.35, 18.65)
        behind = chart["behind_fagan_bradley"]
        self.assertAlmostEqual(behind, 0.8832, delta=0.0003)
        places = {planet["name"]: planet["longitude"] for planet in wheel["planets"]}
        self.assertEqual(len(chart["grahas"]), 9)
        for graha in chart["grahas"]:
            with self.subTest(graha=graha["name"]):
                self.assertAlmostEqual(difference(places[graha["name"]] + behind, graha["longitude"]), 0, delta=0.0001)
        self.assertAlmostEqual(difference(wheel["angles"]["asc"] + behind, chart["ascendant"]), 0, delta=0.0001)

    def test_other_answers_keep_fagan_bradley(self):
        before = get_cosmogram_snapshot(BIRTH, 54.35, 18.65)["planets"]
        jyotish_chart(BIRTH, 54.35, 18.65)
        grahas_by_day(BIRTH, 3)
        self.assertEqual(get_cosmogram_snapshot(BIRTH, 54.35, 18.65)["planets"], before)
        self.assertAlmostEqual(frames.ayanamsha(2451545.0, mean=True), 24.7403, delta=0.0002)

    def test_periods(self):
        self.assertEqual(sum(years for _, years in DASHA_YEARS), 120)
        self.assertEqual(dasha_beginning(0.0), {"lord": "SNode", "began_days_before": 0.0})
        # The middle of Bharani, the nakshatra of Venus, whose period has 20 years.
        middle = dasha_beginning(1.5 * NAKSHATRA)
        self.assertEqual(middle["lord"], "Venus")
        self.assertAlmostEqual(middle["began_days_before"], 10 * YEAR, places=6)
        # Rohini belongs to the Moon, Pushya to Saturn, and Revati, the last one, to Mercury.
        self.assertEqual([dasha_beginning((number - 0.5) * NAKSHATRA)["lord"] for number in (4, 8, 27)], ["Moon", "Saturn", "Mercury"])

    def test_day_by_day(self):
        answer = grahas_by_day(BIRTH, 40)
        self.assertEqual((len(answer["days"]), len(answer["backwards"])), (40, 40))
        later = grahas_at(Moment.parse("1990-06-20T14:30:00+02:00").julian_day)
        self.assertEqual(answer["names"], [name for name, _, _ in later])
        for found, (_, place, _) in zip(answer["days"][31], later):
            self.assertAlmostEqual(difference(found, place), 0, delta=0.001)

    def test_near_the_pole_and_long_ago(self):
        for moment, latitude in (("2026-06-21T00:00:00+00:00", 89.0), ("-001000-01-01T00:00:00+00:00", 25.3)):
            with self.subTest(moment=moment):
                self.assertEqual(len(jyotish_chart(Moment.parse(moment), latitude, 83.0)["grahas"]), 9)


if __name__ == "__main__":
    unittest.main()

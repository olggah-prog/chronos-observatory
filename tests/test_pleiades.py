import unittest
from datetime import date, timedelta

from pleiades import YEARS, _days_of, pleiades_years

DAWN = ("rising", "setting", "last")


def day(month, number):
    """Days since the beginning of a year that is not a leap year."""
    return (date(2001, month, number) - date(2001, 1, 1)).days


class PleiadesTests(unittest.TestCase):
    def test_hesiod(self):
        # Works and Days 383-387: forty nights hidden, seen again at the harvest. In 700 BC the calendar was 8 days ahead of ours.
        greece = _days_of(-699, 38.3, 23.0)
        self.assertAlmostEqual(greece["rising"] - greece["last"], 40, delta=5)
        self.assertAlmostEqual(greece["rising"], day(5, 11), delta=4)
        self.assertAlmostEqual(greece["setting"], day(10, 29), delta=4)

    def test_babylon(self):
        # MUL.APIN: seen on 1 Ajaru, 45 days after the spring equinox of its ideal year.
        babylon = _days_of(-999, 32.5, 44.4)
        self.assertAlmostEqual(babylon["rising"], day(3, 21) + 45, delta=3)

    def test_midnight(self):
        self.assertAlmostEqual(_days_of(500, 53.6, -6.6)["midnight"], day(10, 31), delta=1)
        self.assertAlmostEqual(_days_of(2026, 53.6, -6.6)["midnight"], day(11, 21), delta=1)
        self.assertAlmostEqual(_days_of(500, 53.6, -6.6)["height"], 54.7, delta=0.2)
        self.assertGreater(_days_of(1507, 19.43, -99.13)["height"], 85)  # nearly overhead in Tenochtitlan

    def test_they_move_evenly_through_the_ages(self):
        for latitude in (54.25, 19.5, -13.5, -39.0):
            years = pleiades_years(latitude, 19.0)
            self.assertEqual([found["year"] for found in years], list(YEARS))
            for key in ("midnight", *DAWN):
                for one, two, three in zip(years, years[1:], years[2:]):
                    self.assertGreater(three[key], two[key])
                    self.assertAlmostEqual(two[key], (one[key] + three[key]) / 2, delta=1.6)

    def test_order_in_the_year(self):
        for found in pleiades_years(54.25, 19.0):
            self.assertTrue(found["last"] < found["rising"] < found["midnight"] < found["setting"])

    def test_far_north(self):
        self.assertTrue(all(found[key] is None for found in pleiades_years(70.0, 19.0) for key in DAWN))
        for latitude in (60.0, 62.0, 64.0):
            for found in pleiades_years(latitude, 19.0):
                self.assertTrue(found["rising"] is None or 0 < found["rising"] - found["last"] < 180)


if __name__ == "__main__":
    unittest.main()

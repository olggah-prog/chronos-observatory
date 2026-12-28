import unittest
from datetime import date, timedelta

from astronomy.times import JULIAN, julian_day
from chinese_year import chinese_years, cycle_start, jupiter_station, new_year, start_of_spring


def day_of(year):
    return date(1970, 1, 1) + timedelta(days=new_year(year))


class ChineseYearTests(unittest.TestCase):
    def test_new_years_of_the_calendar(self):
        # 1985 is the year when the second new moon came late; 2034 follows the leap month that many old tables had wrong.
        for expected in ("1900-01-31", "1912-02-18", "1949-01-29", "1966-01-21", "1985-02-20", "2000-02-05", "2023-01-22",
                         "2024-02-10", "2026-02-17", "2027-02-06", "2033-01-31", "2034-02-19"):
            self.assertEqual(day_of(int(expected[:4])).isoformat(), expected)

    def test_new_year_before_the_reform_follows_the_mean_sun(self):
        self.assertEqual(day_of(1368).isoformat(), "1368-01-28")  # the first day of the Ming, 20 January in the Julian calendar

    def test_start_of_spring(self):
        self.assertAlmostEqual(start_of_spring(2026), 1770148920, delta=60)  # 3 February 2026, 20:02 UTC

    def test_cycle_begins_with_a_wood_rat(self):
        self.assertEqual([cycle_start(year) for year in (1983, 1984, 2043, 4, 3, -3999)], [1924, 1984, 1984, 4, -56, -4016])

    def test_sixty_years_have_a_beginning_and_jupiter_goes_on(self):
        for first in (-4016, 4, 1984):
            years = chinese_years(first)
            self.assertEqual((len(years["new_years"]), len(years["springs"])), (61, 61))
            self.assertTrue(all(353 <= b - a <= 385 for a, b in zip(years["new_years"], years["new_years"][1:])))
            self.assertTrue(all(abs(b - a) < 0.1 for a, b in zip(years["jupiter"], years["jupiter"][1:])))
            self.assertAlmostEqual((years["jupiter"][-1] - years["jupiter"][0]) / 61.3, 12 / 11.862, delta=0.02)

    def test_last_sixty_years_reach_the_end_of_the_calendar(self):
        years = chinese_years(2944)
        self.assertNotIn(None, years["new_years"][:56] + years["springs"][:56])

    def test_jupiter_at_the_beginning_of_the_han_calendar(self):
        # In the first month of 104 BC the Year Star rose in the mansions Dou and Niu, which are in the first station.
        self.assertEqual(int(jupiter_station(julian_day(-103, 2, 10, 0, JULIAN))), 0)


if __name__ == "__main__":
    unittest.main()

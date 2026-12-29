import unittest
from datetime import date

from astronomy import places
from jyotish import LAHIRI, NAKSHATRA
from main import weather_by_old_books
from moments import Moment
from old_weather import PENTADS, TITHIS, _greek_days, _seeds, _shaka_year, _tithis_away, babylon, china, greece, maya, moon_ahead, ptolemy


def day(text):
    return Moment.parse(text + "T12:00:00+00:00").julian_day


class OldWeatherTests(unittest.TestCase):
    def test_the_moon_is_back_after_195_lunar_days(self):
        # Brihat Samhita 21.7 says so; it is not true for 195 days of the Sun.
        for start in range(0, 400, 23):
            jd = day("2025-01-01") + start
            later = _tithis_away(jd, TITHIS)
            self.assertAlmostEqual(later - jd, 191.95, delta=1.2)
            moved = places.ecliptic("Moon", later, LAHIRI)[0] - places.ecliptic("Moon", jd, LAHIRI)[0]
            self.assertLess(abs((moved + 180) % 360 - 180), 1.6 * NAKSHATRA)
            self.assertAlmostEqual((moon_ahead(later) - moon_ahead(jd)) % 360, 180, delta=0.01)

    def test_seeds_are_carried_from_winter_to_spring(self):
        self.assertTrue(_seeds(day("2026-01-15"))["carries"])
        self.assertTrue(_seeds(day("2026-04-01"))["carries"])
        self.assertFalse(_seeds(day("2026-08-15"))["carries"])
        self.assertFalse(_seeds(day("2026-10-15"))["carries"])

    def test_shaka_year(self):
        self.assertEqual(_shaka_year(day("2026-01-15")), 1947)
        self.assertEqual(_shaka_year(day("2026-03-15")), 1947)
        self.assertEqual(_shaka_year(day("2026-03-25")), 1948)  # Chaitra began on 19 March 2026
        self.assertEqual(_shaka_year(day("2026-12-29")), 1948)

    def test_maya_year_of_landa(self):
        # Landa's year that begins with 12 K'an; with 584283 it begins on 15 July 1553 (Martin & Skidmore 2012), in the Gregorian calendar 25 July.
        number = date(1553, 7, 25).toordinal() + 1721425
        year = maya(number)
        self.assertEqual((year["bearer"], year["codex_bearer"], year["first_day"]), (3, 2, number))
        self.assertEqual(maya(number - 1)["bearer"], 18)  # the year of Kawak before
        self.assertEqual({maya(number + 365 * i)["bearer"] for i in range(8)}, {3, 8, 13, 18})
        self.assertEqual(maya(number + 364), year)

    def test_ptolemy_takes_the_kind_of_moon_before_the_season(self):
        found = ptolemy(day("2026-12-29"), 54.35, 18.65)
        self.assertEqual(found["quarter"]["kind"], "new")
        self.assertEqual((found["month"]["sign"], found["month"]["part"]), (8, 1))  # new moon of 9 December 2026 at 17° Sagittarius
        for offset in range(0, 365, 40):
            jd = day("2024-01-05") + offset
            found = ptolemy(jd, -33.9, 151.2)
            self.assertLessEqual(found["month"]["utc"], (jd - 2440587.5) * 86400 + 1)
            self.assertGreaterEqual(found["month"]["utc"], found["quarter"]["utc"])

    def test_greek_calendar(self):
        entries, lengths = _greek_days()
        self.assertEqual(sum(lengths), 365)
        for sign, at, _, _ in entries:
            self.assertLessEqual(at, lengths[sign])
        found = greece(day("2026-12-22"))
        self.assertEqual((found["sign"], found["day"]), (9, 1))
        for offset in range(0, 365, 9):
            jd = day("2026-01-01") + offset
            found, now = greece(jd), (jd - 2440587.5) * 86400
            self.assertLess(found["before"]["utc"], now + 86400)
            self.assertGreater(found["after"]["utc"], now - 86400)
            self.assertLess(found["after"]["utc"] - found["before"]["utc"], 60 * 86400)

    def test_pentads(self):
        self.assertEqual(sorted(PENTADS), list(PENTADS))
        self.assertEqual(china(day("2026-02-06"))["now"], 315)
        for offset in range(0, 365, 13):
            jd = day("2026-01-01") + offset
            found, now = china(jd), (jd - 2440587.5) * 86400
            self.assertTrue(now - 90 * 86400 < found["since_utc"] <= now < found["next_utc"] < now + 90 * 86400, (offset, found))

    def test_babylonian_seasons(self):
        self.assertEqual([babylon(day(f"2026-{month}-20"), 32.5, 44.4)["season"] for month in ("01", "04", "07", "10")], ["winter", "wind_spring", "heat", "wind_autumn"])

    def test_everywhere_and_always(self):
        for text in ("-003999-03-01T12:00:00+00:00", "0800-07-01T12:00:00+00:00", "2999-06-01T12:00:00+00:00"):
            for lat in (-90, -67, 0, 90):
                number = int(Moment.parse(text).julian_day + 0.5)
                self.assertEqual(set(weather_by_old_books(text, number, lat, 10)), {"ptolemy", "india", "babylon", "greece", "china", "maya"})


if __name__ == "__main__":
    unittest.main()

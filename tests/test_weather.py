import unittest
from datetime import date, datetime, timedelta, timezone
from unittest.mock import patch

import numpy as np

import weather

HOUR = 3600
WARSAW = (52.23, 21.01)


def span(day, offset_hours=0):
    start = int(datetime(day.year, day.month, day.day, tzinfo=timezone.utc).timestamp()) - offset_hours * HOUR
    return day, start, start + 24 * HOUR


class Offline(unittest.TestCase):
    """Nothing here asks the network."""

    def setUp(self):
        weather._kept.cache_clear()
        weather._station_file.cache_clear()
        self.addCleanup(weather._kept.cache_clear)

    def test_no_source_before_the_measurements_and_far_ahead(self):
        now = datetime(2026, 12, 28, tzinfo=timezone.utc)
        with patch.object(weather, "_ask", side_effect=AssertionError("asked")):
            for day in (date(1500, 1, 1), date(2027, 6, 1)):
                answer = weather.weather_of_day(*span(day), *WARSAW, now=now)
                self.assertEqual((answer["calculated"], answer["measured"], answer["unavailable"]), (None, [], []))

    def test_the_day_must_fit_its_beginning(self):
        day, start, end = span(date(1985, 1, 7))
        for wrong in ((day, start, start + 3 * HOUR), (day, start + 9 * 24 * HOUR, end + 9 * 24 * HOUR)):
            with self.assertRaises(ValueError):
                weather.weather_of_day(*wrong, *WARSAW)

    def test_a_source_that_does_not_answer_is_named_and_not_kept(self):
        with patch.object(weather, "_ask", side_effect=weather.Unavailable("down")), patch.object(weather, "_heights", None):
            answer = weather.weather_of_day(*span(date(1985, 1, 7)), *WARSAW)
        self.assertEqual(sorted(answer["unavailable"]), ["calculated", "measured"])
        self.assertEqual(weather._kept.cache_info().currsize, 0)

    def test_measurements_for_non_commercial_use_and_failed_ones_are_left_out(self):
        import gzip
        rows = ["X,19850107,TMAX,-50,,,E,", "X,19850107,TMIN,-90,,I,S,", "X,19850107,PRCP,12,,,S,", "X,19850107,WT03,1,,,S,", "X,19850108,PRCP,99,,,S,"]
        with patch.object(weather, "_station_file", return_value=gzip.compress("\n".join(rows).encode())):
            self.assertEqual(weather._station_day("X", date(1985, 1, 7)), {"precipitation": 1.2, "seen": ["thunder"]})

    def test_the_years_of_a_station(self):
        self.assertTrue(weather._has_year("1901-1903,1910", 1902))
        self.assertTrue(weather._has_year("1901-1903,1910", 1910))
        self.assertFalse(weather._has_year("1901-1903,1910", 1905))
        self.assertFalse(weather._has_year("", 1905))

    def test_nearest_stations_come_first(self):
        found = weather._near(*WARSAW, 1985)
        self.assertEqual([distance for distance, _ in found], sorted(distance for distance, _ in found))
        self.assertLess(found[0][0], 20)

    def test_a_series_goes_over_the_new_year(self):
        def steps(model, path, cell, first, count):
            return np.arange(first, first + count, dtype=float) if "year_" in path else None
        start = int(datetime(1985, 12, 31, 23, tzinfo=timezone.utc).timestamp())
        with patch.object(weather._Model, "_steps", steps):
            self.assertEqual(list(weather.ERA5.series("temperature_2m", (0, 0), start, 3)), [8759, 0, 1])

    def test_humidity(self):
        self.assertAlmostEqual(float(weather._humidity(20.0, 20.0)), 100)
        self.assertAlmostEqual(float(weather._humidity(20.0, 9.3)), 50, delta=1)


class FromTheSources(unittest.TestCase):
    """Real answers of the open buckets, for days that are known otherwise."""

    def answer(self, *question):
        found = weather.weather_of_day(*question)
        if found["unavailable"]:
            self.skipTest("the sources do not answer")
        return found

    def test_the_great_blizzard_of_1888(self):
        found = self.answer(*span(date(1888, 3, 12), -5), 40.71, -74.0)
        self.assertIsNone(found["calculated"])
        self.assertLess(found["measured"][0]["low"], -10)
        self.assertGreater(found["measured"][0]["new_snow_cm"], 30)

    def test_model_and_station_agree_on_the_frost_of_1985(self):
        found = self.answer(*span(date(1985, 1, 7), 1), *WARSAW)
        self.assertEqual(found["calculated"]["source"], "ERA5")
        self.assertEqual(len(found["calculated"]["hours"]), 24)
        self.assertAlmostEqual(found["calculated"]["day"]["mean"], found["measured"][0]["mean"], delta=3)

    def test_the_days_ahead_are_a_forecast(self):
        tomorrow = datetime.now(timezone.utc).date() + timedelta(days=1)
        found = self.answer(*span(tomorrow, 1), *WARSAW)
        self.assertEqual((found["calculated"]["source"], found["calculated"]["ahead"]), ("ECMWF", True))


if __name__ == "__main__":
    unittest.main()

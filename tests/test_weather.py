import os
import struct
import unittest
import zlib
from datetime import date, datetime, timedelta, timezone
from unittest.mock import Mock, patch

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

    def test_old_stations_come_with_the_site(self):
        with patch.object(weather, "_ask", side_effect=AssertionError("asked")):
            delft, *_ = weather._measured(date(1706, 1, 2), 52.01, 4.36)
            self.assertEqual((delft["source"], delft["readings"]), ("NL", [6.1]))  # 43 degrees Fahrenheit
            vienna, *_ = weather._measured(date(1797, 1, 31), 48.22, 16.36)
            self.assertEqual((vienna["source"], len(vienna["readings"])), ("AT", 3))
            self.assertNotIn("high", vienna)
            prague, *_ = weather._measured(date(1787, 10, 29), 50.09, 14.42)  # the first night of Don Giovanni
            self.assertEqual(prague["source"], "CZ")

    def test_the_parts_of_the_old_stations(self):
        rows = [row for row in weather._stations()[0] if len(row) == 12]
        self.assertEqual({row[7] for row in rows}, {"AT", "CH", "CN", "CZ", "DE", "FR", "JP", "LA", "NL", "SE", "ST"})
        self.assertEqual(sum(int(row[11]) for row in rows), os.path.getsize(weather.OLD_STATIONS + ".bin"))
        for row in rows[::50]:
            first, last = date.fromisoformat(row[8]), date.fromisoformat(row[8]) + timedelta(days=int(row[9]) - 1)
            self.assertTrue(weather._old_station_day(row, first))
            self.assertLess(last, date(1950, 1, 1))
            self.assertIsNone(weather._old_station_day(row, last + timedelta(days=1)))

    def test_a_series_goes_over_the_new_year(self):
        def steps(model, path, cell, first, count):
            return np.arange(first, first + count, dtype=float) if "year_" in path else None
        start = int(datetime(1985, 12, 31, 23, tzinfo=timezone.utc).timestamp())
        with patch.object(weather._Model, "_steps", steps):
            self.assertEqual(list(weather.ERA5.series("temperature_2m", (0, 0), start, 3)), [8759, 0, 1])

    def test_humidity(self):
        self.assertAlmostEqual(float(weather._humidity(20.0, 20.0)), 100)
        self.assertAlmostEqual(float(weather._humidity(20.0, 9.3)), 50, delta=1)


class OldDays(unittest.TestCase):
    """Reading the maps of the 20th Century Reanalysis, out of a small file made here in the same way."""

    CELL = (138, 10)

    def setUp(self):
        for method in (weather._OldDays._tree, weather._OldDays._branches):
            method.cache_clear()
            self.addCleanup(method.cache_clear)
        self.file, self.asked = self.make(steps=100), []

    def make(self, steps):
        def node(level, branches):
            body = b"".join(struct.pack("<2I5Q", size, 0, step, 0, 0, 0, below) for step, size, below in branches)
            return (b"TREE" + struct.pack("<BBH2Q", 1, level, len(branches), 0, 0) + body).ljust(24 + 48 * 64, b"\0")
        maps, places, at = b"", [], 30000
        for step in range(steps):
            values = np.full((181, 360), float(step), dtype="<f4")
            values[0, 0] = -9.96921e36
            packed = zlib.compress(values.view(np.uint8).reshape(-1, 4).T.tobytes())
            places.append((step, len(packed), at + len(maps)))
            maps += packed
        size = len(node(0, []))
        leaves = [places[i:i + 40] for i in range(0, steps, 40)]
        head = b"\x89HDF\r\n\x1a\n".ljust(8100, b"\0") + b"\x03\x02\x04" + struct.pack("<Q4I", 9000, 1, 181, 360, 4)
        tree = node(1, [(leaf[0][0], 0, 9000 + size * (i + 1)) for i, leaf in enumerate(leaves)]) + b"".join(node(0, leaf) for leaf in leaves)
        return (head.ljust(9000, b"\0") + tree).ljust(at, b"\0") + maps

    def ask(self, url, part=None):
        # Work that an earlier test has left behind, when a source did not answer, can ask here too.
        if "/x." in url:
            self.asked.append(url)
        if "1899" not in url:
            return None
        first, last = map(int, part.split("-"))
        return Mock(data=self.file[first:last + 1])

    def test_the_steps_are_found_in_the_tree(self):
        start = int(datetime(1899, 1, 5, tzinfo=timezone.utc).timestamp())  # step 32, and 40 is on the next leaf
        with patch.object(weather, "_ask", self.ask):
            self.assertEqual(list(weather.OLD.series("x", self.CELL, start, 10)), list(range(32, 42)))
        self.assertLess(len(self.asked), 7)

    def test_what_is_not_there_is_missing(self):
        start = int(datetime(1898, 12, 31, 18, tzinfo=timezone.utc).timestamp())
        with patch.object(weather, "_ask", self.ask):
            self.assertTrue(np.array_equal(weather.OLD.series("x", self.CELL, start, 4), [np.nan, np.nan, 0, 1], equal_nan=True))
            self.assertTrue(np.isnan(weather.OLD.series("x", (0, 0), start, 4)).all())

    def test_another_kind_of_file_is_not_read_wrongly(self):
        self.file = b"something else" * 3000
        with patch.object(weather, "_ask", self.ask), self.assertRaises(weather.Unavailable):
            weather.OLD.series("x", self.CELL, int(datetime(1899, 1, 1, tzinfo=timezone.utc).timestamp()), 2)

    def test_on_the_coast_the_square_with_land_is_taken(self):
        cell, height = weather._best_cell(weather.OLD, 40.71, -74.0)
        self.assertIsNotNone(height)
        self.assertLessEqual(abs(cell[0] - 131) + abs(cell[1] - 286), 2)
        self.assertEqual(weather._best_cell(weather.OLD, 0, -30), ((90, 330), None))


class FromTheSources(unittest.TestCase):
    """Real answers of the open buckets, for days that are known otherwise."""

    def answer(self, *question):
        found = weather.weather_of_day(*question)
        if found["unavailable"]:
            self.skipTest("the sources do not answer")
        return found

    def test_the_great_blizzard_of_1888(self):
        found = self.answer(*span(date(1888, 3, 12), -5), 40.71, -74.0)
        self.assertEqual((found["calculated"]["source"], len(found["calculated"]["hours"])), ("20CR", 8))
        self.assertLess(found["calculated"]["day"]["low"], -10)
        self.assertGreater(found["calculated"]["day"]["snowfall"], 10)
        self.assertLess(found["measured"][0]["low"], -10)
        self.assertGreater(found["measured"][0]["new_snow_cm"], 30)

    def test_the_first_day_of_era5_in_the_east(self):
        self.assertEqual(self.answer(*span(date(1940, 1, 1), 9), 35.7, 139.7)["calculated"]["source"], "20CR")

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

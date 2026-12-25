import unittest
from datetime import datetime, timedelta, timezone

from sky_engine import (
    _get_major_aspects,
    get_cosmogram_snapshot,
)


class MajorAspectTests(unittest.TestCase):
    def test_detects_conjunction_with_orb(self):
        planets = [
            {"name": "Sun", "longitude": 10.0},
            {"name": "Moon", "longitude": 13.5},
        ]
        aspects = _get_major_aspects(planets)
        self.assertEqual(len(aspects), 1)
        self.assertEqual(aspects[0]["type"], "conjunction")
        self.assertAlmostEqual(aspects[0]["orb"], 3.5)

    def test_detects_major_aspects_and_respects_orbs(self):
        planets = [
            {"name": "Sun", "longitude": 0.0},
            {"name": "Moon", "longitude": 120.0},
            {"name": "Mars", "longitude": 61.0},
            {"name": "Saturn", "longitude": 94.0},
            {"name": "Jupiter", "longitude": 181.0},
            {"name": "Venus", "longitude": 35.0},
        ]
        aspects = _get_major_aspects(planets)
        found = {(item["planet1"], item["planet2"], item["type"]) for item in aspects}
        self.assertIn(("Sun", "Moon", "trine"), found)
        self.assertIn(("Sun", "Mars", "sextile"), found)
        self.assertIn(("Sun", "Saturn", "square"), found)
        self.assertIn(("Sun", "Jupiter", "opposition"), found)
        self.assertNotIn(("Sun", "Venus", "sextile"), found)

    def test_returns_stable_sorted_results(self):
        planets = [
            {"name": "Sun", "longitude": 0.0},
            {"name": "Moon", "longitude": 2.0},
            {"name": "Mars", "longitude": 118.0},
        ]
        aspects = _get_major_aspects(planets)
        self.assertEqual(
            aspects,
            sorted(aspects, key=lambda item: (item["orb"], item["planet1"], item["planet2"])),
        )


class CosmogramSnapshotTests(unittest.TestCase):
    UTC_TIME = datetime(1990, 5, 20, 12, 30, tzinfo=timezone.utc)

    def test_equivalent_timezone_offsets_produce_same_instant(self):
        utc_result = get_cosmogram_snapshot(
            self.UTC_TIME, observer_lat=54.35, observer_lon=18.65
        )
        local_result = get_cosmogram_snapshot(
            self.UTC_TIME.astimezone(timezone(timedelta(hours=2))),
            observer_lat=54.35,
            observer_lon=18.65,
        )
        self.assertEqual(utc_result["timestamp_utc"], local_result["timestamp_utc"])
        self.assertEqual(utc_result["planets"], local_result["planets"])
        self.assertEqual(utc_result["angles"], local_result["angles"])

    def test_returns_twelve_houses_and_four_angles(self):
        result = get_cosmogram_snapshot(
            self.UTC_TIME, observer_lat=54.35, observer_lon=18.65
        )
        self.assertEqual(len(result["houses"]), 12)
        self.assertTrue(all(1 <= body["house"] <= 12 for body in result["planets"]))
        self.assertEqual(
            set(result["angles"]),
            {"asc", "dsc", "mc", "ic"},
        )
        self.assertEqual(result["meta"]["zodiac"], "sidereal")
        self.assertEqual(result["meta"]["ayanamsha"], "fagan_bradley")

    def test_all_exposed_house_systems_are_supported_at_mid_latitudes(self):
        for code in ("P", "W", "A", "K", "R", "C"):
            with self.subTest(house_system=code):
                result = get_cosmogram_snapshot(
                    self.UTC_TIME,
                    observer_lat=54.35,
                    observer_lon=18.65,
                    house_system=code,
                )
                self.assertEqual(len(result["houses"]), 12)
                self.assertEqual(result["meta"]["house_system"], code)

    def test_rejects_naive_datetime(self):
        with self.assertRaisesRegex(ValueError, "timezone"):
            get_cosmogram_snapshot(
                datetime(1990, 5, 20, 12, 30),
                observer_lat=54.35,
                observer_lon=18.65,
            )

    def test_rejects_invalid_coordinates(self):
        with self.assertRaisesRegex(ValueError, "Latitude/longitude"):
            get_cosmogram_snapshot(
                self.UTC_TIME, observer_lat=91, observer_lon=18.65
            )

    def test_rejects_non_finite_coordinates(self):
        for latitude, longitude in (
            (float("nan"), 18.65),
            (54.35, float("inf")),
        ):
            with self.subTest(latitude=latitude, longitude=longitude):
                with self.assertRaisesRegex(ValueError, "Latitude/longitude"):
                    get_cosmogram_snapshot(
                        self.UTC_TIME,
                        observer_lat=latitude,
                        observer_lon=longitude,
                    )

    def test_rejects_non_ascii_house_system_code(self):
        with self.assertRaisesRegex(ValueError, "ASCII"):
            get_cosmogram_snapshot(
                self.UTC_TIME,
                observer_lat=54.35,
                observer_lon=18.65,
                house_system="Ж",
            )


if __name__ == "__main__":
    unittest.main()

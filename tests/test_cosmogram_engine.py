import unittest

from sky_engine import _get_major_aspects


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


if __name__ == "__main__":
    unittest.main()

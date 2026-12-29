import unittest
from datetime import datetime

from city_search import (
    city_near,
    local_utc_offsets,
    main_city_of_timezone,
    normalize_name,
    search_cities,
)


class CitySearchTests(unittest.TestCase):
    def first(self, query):
        return search_cities(query)[0]

    def test_finds_city_by_russian_and_english_name(self):
        for query in ("Москва", "москва", "Moscow", "моск"):
            with self.subTest(query=query):
                city = self.first(query)
                self.assertEqual((city["name"], city["country"]), ("Moscow", "Russia"))
                self.assertEqual(city["timezone"], "Europe/Moscow")
                self.assertAlmostEqual(city["latitude"], 55.75, places=1)
                self.assertAlmostEqual(city["longitude"], 37.62, places=1)

    def test_accents_and_punctuation_do_not_matter(self):
        self.assertEqual(normalize_name("Санкт-Петербург"), "санкт петербург")
        self.assertEqual(self.first("Gdansk")["name"], "Gdańsk")
        self.assertEqual(self.first("lodz")["name"], "Łódź")
        self.assertEqual(self.first("орёл")["id"], self.first("орел")["id"])

    def test_former_name_is_shown_as_the_match(self):
        city = self.first("Калинин")
        self.assertEqual((city["name"], city["matched_name"]), ("Tver", "Калинин"))
        self.assertIsNone(self.first("Tver")["matched_name"])

    def test_same_named_cities_can_be_told_apart(self):
        found = search_cities("Springfield")
        labels = {(city["name"], city["region"], city["country"]) for city in found}
        self.assertEqual(len(labels), len(found))

    def test_short_or_unknown_query_finds_nothing(self):
        for query in ("", "М", "--", "zzzzqqqq", "%", "м_"):
            with self.subTest(query=query):
                self.assertEqual(search_cities(query), [])


class CurrentCityTests(unittest.TestCase):
    def test_main_city_of_timezone(self):
        self.assertEqual(main_city_of_timezone("Europe/Warsaw")["name"], "Gdańsk")
        self.assertEqual(main_city_of_timezone("Europe/Berlin")["name"], "Berlin")
        self.assertEqual(main_city_of_timezone("Europe/Kiev")["name"], "Kyiv")
        self.assertIsNone(main_city_of_timezone("UTC"))

    def test_city_at_a_point(self):
        self.assertEqual(city_near(54.40, 18.60)["name"], "Gdańsk")
        self.assertIsNotNone(city_near(-60, -179.9))


class LocalOffsetTests(unittest.TestCase):
    def offsets(self, local, zone):
        return local_utc_offsets(datetime.fromisoformat(local), zone)

    def test_uses_the_rules_of_that_date(self):
        cases = [
            ("1980-07-01T12:00", "Europe/Moscow", "+03:00"),
            ("1985-07-01T12:00", "Europe/Moscow", "+04:00"),
            ("2012-01-01T12:00", "Europe/Moscow", "+04:00"),
            ("2020-07-01T12:00", "Europe/Moscow", "+03:00"),
            ("1990-01-15T12:00", "Asia/Kolkata", "+05:30"),
            ("1990-07-15T12:00", "America/New_York", "-04:00"),
        ]
        for local, zone, expected in cases:
            with self.subTest(local=local, zone=zone):
                self.assertEqual(self.offsets(local, zone), [expected])

    def test_repeated_hour_has_two_offsets(self):
        self.assertEqual(
            self.offsets("2020-10-25T02:30", "Europe/Warsaw"), ["+02:00", "+01:00"]
        )

    def test_skipped_hour_has_none(self):
        self.assertEqual(self.offsets("2020-03-29T02:30", "Europe/Warsaw"), [])

    def test_local_mean_time_keeps_seconds(self):
        self.assertEqual(self.offsets("1850-01-01T12:00", "Europe/Moscow"), ["+02:30:17"])

    def test_rejects_bad_input(self):
        with self.assertRaises(ValueError):
            self.offsets("2020-01-01T12:00", "Mars/Olympus")
        with self.assertRaises(ValueError):
            self.offsets("2020-01-01T12:00+02:00", "Europe/Warsaw")


if __name__ == "__main__":
    unittest.main()

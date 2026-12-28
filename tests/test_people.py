import gzip
import json
import unittest

from astronomy.times import GREGORIAN, JULIAN, julian_day
from city_search import normalize_name
from moments import Moment
from people_search import COLUMNS, FIELDS, MOST_AT_ONCE, PEOPLE_PATH, PROPOSED_PATH, TIMES_PATH, find_people, person_details


def first(query, **choice):
    return find_people(query, **choice)["people"][0]


class SearchTests(unittest.TestCase):
    def test_finds_by_any_part_of_the_name_in_two_languages(self):
        for query in ("Einstein", "einst", "Albert Einstein", "einstein alb", "Эйнштейн", "альберт эйнш"):
            with self.subTest(query=query):
                self.assertEqual(first(query)["id"], "Q937")

    def test_shows_the_name_that_was_searched_for(self):
        self.assertIsNone(first("Einstein")["matched_name"])
        self.assertIn("пушкин", normalize_name(first("Пушкин")["matched_name"]))

    def test_accents_do_not_matter(self):
        self.assertEqual(first("Bronte charlotte")["name"], "Charlotte Brontë")

    def test_odd_queries_do_no_harm(self):
        for query in ('"', "a", "*", "zzzzqqqq", '"zzzz" OR "einstein', "--"):
            with self.subTest(query=query):
                self.assertEqual(find_people(query), {"people": [], "more": False})

    def test_lists_go_on_where_they_stopped(self):
        one, two = find_people(), find_people(start=MOST_AT_ONCE)
        self.assertTrue(one["more"])
        self.assertEqual(len(one["people"]), MOST_AT_ONCE)
        self.assertFalse({item["id"] for item in one["people"]} & {item["id"] for item in two["people"]})

    def test_choice_by_field_and_known_time(self):
        self.assertTrue(all(item["field"] == "music" for item in find_people(field="music")["people"]))
        self.assertTrue(all(item["time_known"] for item in find_people(with_time=True)["people"]))
        with self.assertRaises(ValueError):
            find_people(field="astrology")


class BirthTests(unittest.TestCase):
    def test_dates_are_gregorian_whatever_the_source_had(self):
        # Known in both calendars.
        cases = {
            "Q935": ("1643-01-04", "julian"),  # Newton, 25 December 1642
            "Q762": ("1452-04-24", "julian"),  # Leonardo da Vinci, 15 April 1452
            "Q7200": ("1799-06-06", "julian"),  # Pushkin, 26 May 1799
            "Q1339": ("1685-03-31", "julian"),  # Bach, 21 March 1685
            "Q937": ("1879-03-14", "gregorian"),
        }
        for person, (birth, calendar) in cases.items():
            with self.subTest(person=person):
                details = person_details(person)
                self.assertEqual((details["birth"], details["calendar"], details["precision"]), (birth, calendar, "day"))

    def test_gregorian_days_before_that_calendar_are_read_as_julian(self):
        details = person_details("Q162819")  # Catherine of Aragon, 16 December 1485
        self.assertEqual((details["birth"], details["calendar"]), ("1485-12-25", "doubtful"))

    def test_no_time_is_made_up(self):
        details = person_details("Q762")
        self.assertIsNone(details["time"])
        self.assertEqual(details["local"], "1452-04-24T12:00")

    def test_known_time_comes_with_its_source(self):
        details = person_details("Q937")
        self.assertEqual((details["time"], details["local"]), ("11:30", "1879-03-14T11:30"))
        self.assertEqual([source.get("for") for source in details["sources"]], [None, "time"])

    def test_no_chart_without_a_day(self):
        details = person_details("Q692")  # Shakespeare, April 1564
        self.assertEqual((details["birth"], details["precision"], details["local"]), ("1564-04", "month", None))

    def test_unknown_people(self):
        for person in ("Q1", "", "937", "Q937'"):
            with self.subTest(person=person):
                self.assertIsNone(person_details(person))


class ProposedDatesTests(unittest.TestCase):
    def test_found_in_two_languages(self):
        for query, person in {"Jesus Christ": "Q302", "Иисус": "Q302", "Христос": "Q302", "Muhammad": "Q9458", "Мухаммед": "Q9458"}.items():
            with self.subTest(query=query):
                self.assertEqual(first(query)["id"], person)

    def test_no_chart_without_a_choice(self):
        for person in ("Q302", "Q9458"):
            with self.subTest(person=person):
                details = person_details(person)
                self.assertEqual((details["birth"], details["precision"], details["local"]), (None, "proposed", None))

    def test_dates_are_those_of_the_sources(self):
        # As the sources write them, in the Julian calendar; year 0 is 1 BC.
        written = {
            "Q302.tradition": (0, 12, 25), "Q302.epiphanius": (-1, 1, 6), "Q302.clement": (-2, 11, 18),
            "Q302.martin": (-2, 9, 11), "Q302.molnar": (-5, 4, 17), "Q302.hughes": (-6, 9, 15),
            "Q9458.falaki": (571, 4, 20), "Q9458.tradition": (570, 8, 20), "Q9458.hijri": (570, 5, 5),
        }
        self.assertEqual({date["id"] for person in ("Q302", "Q9458") for date in person_details(person)["proposed"]}, set(written))
        for person, date in written.items():
            with self.subTest(person=person):
                details = person_details(person)
                year, month, day = details["birth"].rsplit("-", 2)
                in_file = julian_day(int(year), int(month), int(day), 12, GREGORIAN)
                self.assertEqual(in_file, julian_day(*date, 12, JULIAN))
                self.assertIsNone(details["time"])
                self.assertEqual((details["local"], details["precision"]), (details["birth"] + "T12:00", "day"))
                Moment.parse(details["local"] + ":00" + details["offset"])

    def test_unknown_choice(self):
        for person in ("Q302.nobody", "Q302.", "Q937.molnar"):
            with self.subTest(person=person):
                self.assertIsNone(person_details(person))


class DataTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        with gzip.open(PEOPLE_PATH, "rt", encoding="utf-8", newline="\n") as source:
            cls.people = [dict(zip(COLUMNS, line.rstrip("\n").split("\t"), strict=True)) for line in source]

    def test_rows_are_whole(self):
        self.assertEqual(len({person["id"] for person in self.people}), len(self.people))
        for person in self.people:
            self.assertTrue(person["name"])
            self.assertIn(person["field"], FIELDS)
            self.assertIn(person["precision"], ("day", "month", "year"))
            self.assertEqual(bool(person["latitude"]), bool(person["timezone"]), person["id"])
            if person["precision"] == "day":
                Moment.parse(person["birth"] + "T12:00:00+00:00")

    def test_people_with_proposed_dates_are_described_once(self):
        listed = {person["id"] for person in self.people}
        with open(PROPOSED_PATH, encoding="utf-8") as source:
            for person in json.load(source):
                self.assertEqual("name" in person, person["id"] not in listed, person["id"])

    def test_no_children(self):
        self.assertFalse([person["id"] for person in self.people if not person["death"] and person["birth"] > "2009"])

    def test_every_time_belongs_to_a_whole_date(self):
        whole = {person["id"] for person in self.people if person["precision"] == "day"}
        with open(TIMES_PATH, encoding="utf-8") as source:
            rows = [line.rstrip("\n").split("\t") for line in source if not line.startswith("#")]
        self.assertTrue(rows)
        for person, time, offset, record in rows:
            self.assertIn(person, whole)
            self.assertRegex(time, r"^([01]\d|2[0-3]):[0-5]\d$")
            self.assertRegex(offset, r"^[+-]\d\d:\d\d(:\d\d)?$")
            self.assertTrue(record)


if __name__ == "__main__":
    unittest.main()

import json
import os
import unittest

from astronomy.times import GREGORIAN, JULIAN, julian_day
from city_search import local_utc_offsets
from moments import Moment, parse_local

PATH = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "frontend", "src", "data", "history.json")
CLIMATE_PATH = os.path.join(os.path.dirname(PATH), "climate.json")
GROUPS = {"war", "politics", "space", "discovery", "disaster", "quake", "volcano", "storm", "strange"}

# The clock of the source is not the one that the time zone of the place has for that day.
OTHER_CLOCK = {
    "sputnik", "gagarin", "tereshkova",  # Moscow time
    "october-revolution",  # Petrograd had its own time, half an hour behind Moscow, and an hour of summer time
    "tunguska",  # UTC+7 in the source
    "barbarossa",  # German summer time
    "ww2-end-europe",  # Central European Time, though Germany had summer time
    "cascadia",  # today's Pacific Time
}
# Mean time of the place itself; the time zone has that of its main city.
MEAN_TIME = {"columbus", "luther", "us-independence", "krakatoa", "dark-day", "hurricane-1780", "tambora"}


def seconds(offset):
    parts = [int(part) for part in offset[1:].split(":")]
    return (-1 if offset[0] == "-" else 1) * sum(part * unit for part, unit in zip(parts, (3600, 60, 1)))


class HistoryTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        with open(PATH, encoding="utf-8") as source:
            cls.events = json.load(source)
        cls.by_id = {event["id"]: event for event in cls.events}

    def moment(self, event):
        return Moment.parse(event["local"] + ":00" + event["offset"])

    def test_events_are_whole_and_in_order(self):
        self.assertEqual(len(self.by_id), len(self.events))
        moments = [self.moment(event) for event in self.events]
        self.assertEqual(moments, sorted(moments))
        for event in self.events:
            with self.subTest(event=event["id"]):
                self.assertIn(event["group"], GROUPS)
                self.assertIn(event["time"], ("known", "about", "unknown"))
                self.assertTrue(event["title"] and event["note"] and event["source"]["title"])
                self.assertTrue(event["source"]["url"].startswith("https://"))
                if event["time"] == "unknown":
                    self.assertTrue(event["local"].endswith("T12:00"))

    def test_offsets_are_those_of_the_place(self):
        for event in self.events:
            place = event["place"]
            with self.subTest(event=event["id"]):
                if event["id"] in MEAN_TIME:
                    self.assertAlmostEqual(seconds(event["offset"]), place["longitude"] * 240, delta=1)
                elif event["id"] not in OTHER_CLOCK and place["timezone"]:
                    self.assertIn(event["offset"], local_utc_offsets(parse_local(event["local"]), place["timezone"]))

    def test_moments_given_in_utc_by_the_sources(self):
        cases = {
            "gagarin": "1961-04-12T06:07", "sputnik": "1957-10-04T19:28", "tereshkova": "1963-06-16T09:29",
            "moon-landing": "1969-07-20T20:17", "challenger": "1986-01-28T16:39", "pearl-harbor": "1941-12-07T18:18",
            "trinity": "1945-07-16T11:29", "san-francisco": "1906-04-18T13:12", "titanic": "1912-04-15T02:38",
            "tsunami-2004": "2004-12-26T00:58", "ww1-end": "1918-11-11T11:00",
            "messina": "1908-12-28T04:20", "kanto": "1923-09-01T02:58", "sanriku-1896": "1896-06-15T10:32", "ashgabat": "1948-10-05T20:12",
            "kamchatka-1952": "1952-11-04T16:58", "lituya": "1958-07-10T06:15", "chile-1960": "1960-05-22T19:11", "alaska-1964": "1964-03-28T03:36",
            "tangshan": "1976-07-27T19:42", "st-helens": "1980-05-18T15:32", "spitak": "1988-12-07T07:41", "katrina": "2005-08-29T11:10",
            "haiti": "2010-01-12T21:53", "tohoku": "2011-03-11T05:46", "sandy": "2012-10-29T23:30", "chelyabinsk": "2013-02-15T03:20",
            "haiyan": "2013-11-07T20:40", "hunga-tonga": "2022-01-15T04:14", "turkey-2023": "2023-02-06T01:17", "kamchatka-2025": "2025-07-29T23:24",
            "galveston": "1900-09-09T02:00",
        }
        for event, utc in cases.items():
            with self.subTest(event=event):
                self.assertEqual(self.moment(self.by_id[event]), Moment.parse(utc + ":00+00:00"))

    def test_old_days_are_those_of_the_julian_calendar(self):
        for event, date in {"caesar": (-43, 3, 15), "constantinople": (1453, 5, 29), "columbus": (1492, 10, 12), "luther": (1517, 10, 31), "vesuvius": (79, 8, 24),
                            "crete-365": (365, 7, 21), "shaanxi": (1556, 1, 23), "nuremberg-1561": (1561, 4, 14)}.items():
            with self.subTest(event=event):
                year, month, day = self.by_id[event]["local"].split("T")[0].rsplit("-", 2)
                self.assertEqual(julian_day(int(year), int(month), int(day), 12, GREGORIAN), julian_day(*date, 12, JULIAN))

    def test_el_nino_and_la_nina_are_in_order(self):
        with open(CLIMATE_PATH, encoding="utf-8") as source:
            periods = json.load(source)
        self.assertEqual([p["start"] for p in periods], sorted(p["start"] for p in periods))
        for period in periods:
            with self.subTest(start=period["start"]):
                self.assertIn(period["phase"], ("nino", "nina"))
                self.assertGreaterEqual(period["index"] if period["phase"] == "nino" else -period["index"], 1.5)
                self.assertEqual("peak" in period, "end" in period)
                if "end" in period:
                    self.assertTrue(period["start"] <= period["peak"] <= period["end"])


if __name__ == "__main__":
    unittest.main()
